import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { body } from 'express-validator';
import { env } from '../config/env.js';
import { execute, getDialect, query, queryOne, transaction } from '../config/db.js';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { getOrCreateFirebaseUser } from '../../src/db/users.ts';
import {
  authenticate,
  invalidateUserAuthCache,
  markJtiRevoked,
  recordUserSession,
  signAccessToken,
} from '../middleware/auth.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { avatarUpload, removeUploadedFile, verifyImageSignature } from '../middleware/upload.js';
import { emitToUser, logAudit } from '../services/auditService.js';
import {
  buildInvitationEmail,
  buildOtpVerificationEmail,
  buildPasswordResetEmail,
  isSmtpAuthBlocked,
  isSmtpConfigured,
  sendMail,
} from '../services/mailService.js';
import { recordMonitoringEvent } from '../services/monitoringService.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';
import { maskEmail, normalizePhoneE164 } from '../utils/phone.js';

const router = express.Router();

const OTP_TTL_MINUTES = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification code requests. Please wait before requesting another code.' },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP verification attempts. Please wait before trying again.' },
});

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtpCode(identifier, purpose, otpCode) {
  const normalized = `${String(identifier || '').trim().toLowerCase()}:${String(purpose || 'registration')}:${String(otpCode || '').trim()}`;
  return crypto.createHmac('sha256', env.otpSecret).update(normalized).digest('hex');
}

function verifyOtpHash(identifier, purpose, otpCode, expectedHash) {
  if (!expectedHash) return false;
  const candidate = Buffer.from(hashOtpCode(identifier, purpose, otpCode), 'hex');
  const stored = Buffer.from(String(expectedHash), 'hex');
  if (candidate.length === 0 || candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function parseSqlUtcMs(ts) {
  if (!ts) return NaN;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : NaN;
  const raw = String(ts).trim();
  if (!raw) return NaN;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw) && !raw.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(raw)) {
    return new Date(`${raw.replace(' ', 'T')}Z`).getTime();
  }
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const normalized = iso.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  return new Date(normalized).getTime();
}

function isOtpPreviewFallbackEnabled() {
  return env.nodeEnv !== 'production';
}

async function getCooldownRemainingSeconds(email, purpose, channel = null) {
  const latest = channel
    ? await queryOne(
        `SELECT created_at FROM otp_tokens WHERE email = ? AND purpose = ? AND channel = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1`,
        [email, purpose, channel]
      )
    : await queryOne(
        `SELECT created_at FROM otp_tokens WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1`,
        [email, purpose]
      );
  if (!latest?.created_at) return 0;
  const createdMs = parseSqlUtcMs(latest.created_at);
  if (Number.isNaN(createdMs)) return 0;
  const elapsedSec = Math.floor((Date.now() - createdMs) / 1000);
  return Math.max(0, OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
}

function buildPendingRegistrationToken(user) {
  return jwt.sign(
    {
      typ: 'pending_registration',
      userId: user.id,
      email: user.email,
      phone: user.phone,
    },
    env.otpSecret,
    { expiresIn: '45m' }
  );
}

function getVerificationChannelsAvailability() {
  return {
    email: {
      available: isSmtpConfigured() && !isSmtpAuthBlocked(),
      previewFallbackAvailable: isOtpPreviewFallbackEnabled(),
      label: 'Email OTP',
    },
  };
}

function validateOptionalAvatarUpload(req, res, next) {
  if (!req.file) return next();
  if (!verifyImageSignature(req.file.path)) {
    removeUploadedFile(req.file.path);
    return res.status(400).json({
      error: 'Invalid or unsafe image file. Allowed formats: JPG, JPEG, PNG, and WEBP.',
    });
  }
  next();
}

function requireValidAvatarUpload(req, res, next) {
  if (!req.file) {
    return res.status(400).json({
      error: 'Profile image is required (JPG, JPEG, PNG, or WEBP, max 5MB).',
    });
  }
  if (!verifyImageSignature(req.file.path)) {
    removeUploadedFile(req.file.path);
    return res.status(400).json({
      error: 'Invalid or unsafe image file. Allowed formats: JPG, JPEG, PNG, and WEBP.',
    });
  }
  next();
}

function parseJsonSafe(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function formatSafeUser(user, memberships = []) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    avatar_url: user.avatar_url || null,
    bio: user.bio || '',
    location: user.location || '',
    privacy_settings: parseJsonSafe(user.privacy_settings_json, {
      profile_visibility: 'workspace',
      show_online_status: true,
      activity_tracking: true,
    }),
    dashboard_preferences: parseJsonSafe(user.dashboard_preferences_json, {
      density: 'comfortable',
      default_tab: 'overview',
      widgets: {
        sales_kpis: true,
        finance_summary: true,
        daily_chart: true,
        top_products: true,
        branch_performance: true,
        audit_activity: true,
        payroll_summary: true,
      },
    }),
    must_change_password: Boolean(user.must_change_password),
    is_email_verified: Boolean(user.is_email_verified),
    whatsapp_available: Boolean(user.whatsapp_available),
    is_platform_admin: Boolean(user.is_platform_admin),
    preferred_language: ['en', 'rw', 'fr'].includes(user.preferred_language) ? user.preferred_language : 'en',
    theme_preference: user.theme_preference === 'dark' ? 'dark' : 'light',
    account_category: resolveAccountCategory(user, memberships),
    requires_password_change: Boolean(user.must_change_password),
    requires_profile_image: false,
  };
}

async function getUserMemberships(userId, isPlatformAdmin = false) {
  const direct = await query(
    `SELECT bm.id AS membership_id, bm.business_id, bm.assigned_branch_id, bm.all_branches_access,
            bm.job_title, bm.status, b.name AS business_name, b.business_code, b.slug AS business_slug,
            b.category AS business_category, b.currency_code, b.country, b.logo_url,
            b.tax_enabled, b.default_tax_rate, b.status AS business_status,
            b.setup_completed, b.phone AS business_phone, b.phone_on_whatsapp AS business_phone_on_whatsapp,
            r.code AS role_code, r.name AS role_name
     FROM business_members bm
     JOIN businesses b ON b.id = bm.business_id
     JOIN roles r ON r.id = bm.role_id
     WHERE bm.user_id = ? AND bm.status = 'active' AND b.status != 'deleted' AND b.deleted_at IS NULL
     ORDER BY bm.id ASC`,
    [userId]
  );

  if (!isPlatformAdmin) return direct;

  const directIds = new Set(direct.map((m) => m.business_id));
  const allBusinesses = await query(
    `SELECT id AS business_id, name AS business_name, business_code, slug AS business_slug,
            category AS business_category, currency_code, country, logo_url,
            tax_enabled, default_tax_rate, status AS business_status,
            setup_completed, phone AS business_phone, phone_on_whatsapp AS business_phone_on_whatsapp
     FROM businesses
     WHERE status != 'deleted' AND deleted_at IS NULL
     ORDER BY id DESC`
  );
  const superAdminEntries = allBusinesses
    .filter((b) => !directIds.has(b.business_id))
    .map((b) => ({
      membership_id: 0,
      business_id: b.business_id,
      assigned_branch_id: null,
      all_branches_access: 1,
      job_title: 'Platform Super Admin',
      status: 'active',
      business_name: b.business_name,
      business_code: b.business_code,
      business_slug: b.business_slug,
      business_category: b.business_category,
      currency_code: b.currency_code,
      country: b.country,
      logo_url: b.logo_url,
      tax_enabled: b.tax_enabled,
      default_tax_rate: b.default_tax_rate,
      business_status: b.business_status,
      setup_completed: b.setup_completed,
      business_phone: b.business_phone,
      business_phone_on_whatsapp: b.business_phone_on_whatsapp,
      role_code: 'business_owner',
      role_name: 'Super Admin Control',
    }));

  return [...direct, ...superAdminEntries];
}

function resolveAccountCategory(user, memberships = []) {
  if (user?.is_platform_admin) return 'platform_super_admin';
  if (memberships.some((m) => m.role_code === 'business_owner' || m.role_code === 'business_admin')) {
    return 'business_admin';
  }
  if (memberships.length > 0) return 'employee';
  return 'customer';
}

// Public OTP Channel Availability Metadata (never leaks secrets)
router.get('/verification-channels', (_req, res) => {
  res.json({
    otpTtlSeconds: OTP_TTL_MINUTES * 60,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    previewFallbackAvailable: isOtpPreviewFallbackEnabled(),
    serverTimeMs: Date.now(),
    channels: getVerificationChannelsAvailability(),
  });
});

// Public Customer Registration Step 1: Validate & store all required details first, keep pending until OTP verified
router.post(
  '/register',
  otpSendLimiter,
  avatarUpload.single('avatar'),
  validateOptionalAvatarUpload,
  [
    body('full_name').trim().isLength({ min: 2, max: 140 }).withMessage('Full name is required (at least 2 characters)'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email address is required'),
    body('phone').trim().notEmpty().withMessage('Phone number is required'),
    body('password').custom((val) => {
      const err = validatePasswordStrength(val);
      if (err) throw new Error(err);
      return true;
    }),
    body('confirm_password').custom((val, { req }) => {
      if (val !== req.body.password) throw new Error('Passwords do not match');
      return true;
    }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const regSetting = await queryOne(
        `SELECT setting_value FROM platform_settings WHERE setting_key = 'allow_customer_registration'`
      );
      if (regSetting && regSetting.setting_value === '0') {
        if (req.file?.path) removeUploadedFile(req.file.path);
        return res.status(403).json({
          error: 'New customer self-registration is temporarily paused by Platform Administration.',
          code: 'REGISTRATION_PAUSED',
        });
      }
      const {
        full_name,
        email,
        phone,
        password,
        preferred_language,
        whatsapp_available,
      } = req.body;
      const safeLang = ['en', 'rw', 'fr'].includes(preferred_language) ? preferred_language : 'en';
      const isWaAvailable =
        whatsapp_available === true ||
        whatsapp_available === 'true' ||
        whatsapp_available === '1' ||
        whatsapp_available === 1;

      const phoneCheck = normalizePhoneE164(phone);
      if (!phoneCheck.valid) {
        if (req.file?.path) removeUploadedFile(req.file.path);
        return res.status(422).json({ error: phoneCheck.error, code: 'INVALID_PHONE_NUMBER' });
      }
      const normalizedPhone = phoneCheck.e164;

      const existingByEmail = await queryOne(
        'SELECT id, email, phone, is_email_verified FROM users WHERE email = ?',
        [email]
      );
      if (existingByEmail) {
        if (req.file?.path) removeUploadedFile(req.file.path);
        const alreadyVerified = Boolean(existingByEmail.is_email_verified);
        return res.status(409).json({
          error: alreadyVerified
            ? 'An account with this email address already exists. Please sign in instead.'
            : 'An account with this email address already exists and is waiting for email verification. Please sign in to finish verifying.',
          code: 'DUPLICATE_EMAIL',
        });
      }

      const existingByPhone = await queryOne(
        'SELECT id FROM users WHERE phone = ?',
        [normalizedPhone]
      );
      if (existingByPhone) {
        if (req.file?.path) removeUploadedFile(req.file.path);
        return res.status(409).json({
          error: 'An account with this phone number already exists. Please use another number or sign in.',
          code: 'DUPLICATE_PHONE',
        });
      }

      const avatarUrl = req.file ? `/uploads/avatars/${req.file.filename}` : null;
      const passwordHash = await bcrypt.hash(password, 10);

      const userId = await transaction(async (tx) => {
        const uRes = await tx.execute(
          `INSERT INTO users (full_name, email, phone, avatar_url, password_hash, is_email_verified, whatsapp_available, is_platform_admin, preferred_language)
           VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?)`,
          [full_name.trim(), email, normalizedPhone, avatarUrl, passwordHash, isWaAvailable ? 1 : 0, safeLang]
        );
        const newUserId = uRes.insertId;
        await tx.execute('INSERT INTO customer_profiles (user_id) VALUES (?)', [newUserId]);
        await tx.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [newUserId]);
        return newUserId;
      });

      const pendingUser = { id: userId, email, phone: normalizedPhone };
      const pendingToken = buildPendingRegistrationToken(pendingUser);

      await logAudit({
        userId,
        action: 'customer.registered_pending_verification',
        entityType: 'user',
        entityId: userId,
        ipAddress: req.ip,
      });

      return res.status(201).json({
        requiresVerification: true,
        pending_token: pendingToken,
        masked_email: maskEmail(email),
        channels: getVerificationChannelsAvailability(),
        expiresInSeconds: OTP_TTL_MINUTES * 60,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        message: 'Account details saved. Request an Email OTP verification code to activate your account.',
      });
    } catch (err) {
      if (req.file?.path) removeUploadedFile(req.file.path);
      next(err);
    }
  }
);

// Public Customer Registration Step 2: Send 6-digit Email OTP verification code
router.post(
  '/registration/send-otp',
  otpSendLimiter,
  [
    body('pending_token').trim().notEmpty().withMessage('Registration session token is required'),
    body('channel')
      .optional()
      .trim()
      .isIn(['email'])
      .withMessage('Only Email OTP verification is supported.'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { pending_token } = req.body;
      const channel = 'email';
      let decoded;
      try {
        decoded = jwt.verify(String(pending_token), env.otpSecret);
        if (decoded?.typ !== 'pending_registration' || !decoded?.userId) {
          throw new Error('Invalid token type');
        }
      } catch {
        return res.status(401).json({
          error: 'Your registration session has expired. Please restart registration or sign in to continue verification.',
          code: 'PENDING_SESSION_EXPIRED',
        });
      }

      const user = await queryOne(
        `SELECT id, full_name, email, phone, is_active, is_email_verified
         FROM users WHERE id = ?`,
        [decoded.userId]
      );
      if (!user || !user.is_active) {
        return res.status(404).json({ error: 'Pending registration account was not found.' });
      }
      if (user.is_email_verified) {
        return res.status(409).json({
          error: 'Your account is already verified. Please sign in to continue.',
          code: 'ALREADY_VERIFIED',
        });
      }

      const cooldown = await getCooldownRemainingSeconds(user.email, 'registration', channel);
      if (cooldown > 0) {
        return res.status(429).json({
          error: `Please wait ${cooldown} seconds before requesting another email verification code.`,
          retryAfterSeconds: cooldown,
        });
      }

      const otpCode = generateOtpCode();
      const otpHash = hashOtpCode(`${user.id}:email:${user.email}`, 'registration', otpCode);
      const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();
      const destinationMasked = maskEmail(user.email);

      // Invalidate any previous unused registration OTPs
      await execute(
        `UPDATE otp_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = 'registration' AND used_at IS NULL`,
        [user.id]
      );

      const insertRes = await execute(
        `INSERT INTO otp_tokens (email, channel, destination_masked, user_id, purpose, otp_hash, max_attempts, ip_address, expires_at)
         VALUES (?, 'email', ?, ?, 'registration', ?, ?, ?, ?)`,
        [user.email, destinationMasked, user.id, otpHash, OTP_MAX_ATTEMPTS, req.ip || null, expiresAt]
      );

      const emailPayload = buildOtpVerificationEmail({
        fullName: user.full_name,
        otpCode,
        expiresMinutes: OTP_TTL_MINUTES,
        purposeLabel: 'account verification',
      });
      const deliveryResult = await sendMail({
        to: user.email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!deliveryResult.delivered) {
        if (isOtpPreviewFallbackEnabled()) {
          await execute('UPDATE otp_tokens SET provider_message_id = ? WHERE id = ?', [
            'preview-fallback',
            insertRes.insertId,
          ]);
          const expiresInSeconds = OTP_TTL_MINUTES * 60;
          return res.json({
            sent: true,
            channel: 'email',
            delivery_mode: 'preview',
            devOtpPreview: otpCode,
            destination_masked: destinationMasked,
            expiresInSeconds,
            resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
            serverTimeMs: Date.now(),
            message: `Your 6-digit verification code is ready right here on screen (valid for ${OTP_TTL_MINUTES} minutes).`,
          });
        }
        await execute('DELETE FROM otp_tokens WHERE id = ?', [insertRes.insertId]);
        return res.status(503).json({
          error: deliveryResult.error || 'Unable to deliver verification email via SMTP. Please try again shortly.',
          code: deliveryResult.reason || 'EMAIL_DELIVERY_FAILED',
        });
      }

      if (deliveryResult.messageId) {
        await execute('UPDATE otp_tokens SET provider_message_id = ? WHERE id = ?', [
          String(deliveryResult.messageId).slice(0, 180),
          insertRes.insertId,
        ]);
      }

      res.json({
        sent: true,
        channel: 'email',
        delivery_mode: 'email',
        destination_masked: destinationMasked,
        expiresInSeconds: OTP_TTL_MINUTES * 60,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        serverTimeMs: Date.now(),
        message: `A 6-digit verification code has been sent via Email to ${destinationMasked}.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Public Customer Registration Step 3: Verify 6-digit Email OTP and activate account
router.post(
  '/registration/verify-otp',
  otpVerifyLimiter,
  [
    body('pending_token').trim().notEmpty().withMessage('Registration session token is required'),
    body('channel').optional().trim().isIn(['email']).withMessage('Only Email OTP verification is supported.'),
    body('otp_code').trim().matches(/^\d{6}$/).withMessage('Enter a valid 6-digit verification code'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { pending_token, otp_code } = req.body;
      const channel = 'email';
      let decoded;
      try {
        decoded = jwt.verify(String(pending_token), env.otpSecret);
        if (decoded?.typ !== 'pending_registration' || !decoded?.userId) {
          throw new Error('Invalid token type');
        }
      } catch {
        return res.status(401).json({
          error: 'Your registration session has expired. Please restart registration or sign in.',
          code: 'PENDING_SESSION_EXPIRED',
        });
      }

      const user = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available,
                is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [decoded.userId]
      );
      if (!user || !user.is_active) {
        return res.status(404).json({ error: 'Account not found.' });
      }

      const record = await queryOne(
        `SELECT * FROM otp_tokens
         WHERE user_id = ? AND purpose = 'registration' AND channel = 'email' AND used_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [user.id]
      );
      if (!record) {
        return res.status(400).json({
          error: 'No active email verification code found. Please request a new code.',
        });
      }

      const expiresMs = parseSqlUtcMs(record.expires_at);
      if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [record.id]);
        return res.status(400).json({
          error: 'This verification code has expired. Request a fresh code to continue.',
        });
      }

      if (Number(record.attempts || 0) >= Number(record.max_attempts || OTP_MAX_ATTEMPTS)) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [record.id]);
        return res.status(429).json({
          error: 'Too many incorrect attempts. Please request a new verification code.',
        });
      }

      const valid = verifyOtpHash(`${user.id}:email:${user.email}`, 'registration', otp_code, record.otp_hash);
      if (!valid) {
        const nextAttempts = Number(record.attempts || 0) + 1;
        const maxAttempts = Number(record.max_attempts || OTP_MAX_ATTEMPTS);
        if (nextAttempts >= maxAttempts) {
          await execute(`UPDATE otp_tokens SET attempts = ?, used_at = datetime('now') WHERE id = ?`, [
            nextAttempts,
            record.id,
          ]);
          return res.status(429).json({
            error: 'Maximum verification attempts reached. Please request a new verification code.',
          });
        }
        await execute('UPDATE otp_tokens SET attempts = ? WHERE id = ?', [nextAttempts, record.id]);
        return res.status(400).json({
          error: `Incorrect verification code. ${maxAttempts - nextAttempts} attempt(s) remaining.`,
        });
      }

      await transaction(async (tx) => {
        await tx.execute(
          `UPDATE otp_tokens SET used_at = datetime('now') WHERE user_id = ? AND purpose = 'registration' AND used_at IS NULL`,
          [user.id]
        );
        await tx.execute(
          `UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`,
          [user.id]
        );
      });

      const refreshedUser = {
        ...user,
        is_email_verified: 1,
      };
      const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));
      const { token, jti } = signAccessToken(refreshedUser);
      await recordUserSession(user.id, jti, req);

      await logAudit({
        userId: user.id,
        action: 'customer.verified_email',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });

      res.json({
        verified: true,
        channel,
        message: 'Your email has been verified and your account is now active.',
        token,
        user: formatSafeUser(refreshedUser, memberships),
        memberships,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/verify-email',
  otpVerifyLimiter,
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('otp_code').trim().matches(/^\d{6}$/).withMessage('A valid 6-digit verification code is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { email, otp_code } = req.body;
      const user = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available, is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE email = ?`,
        [email]
      );
      if (!user) return res.status(404).json({ error: 'Account not found' });

      const record = await queryOne(
        `SELECT * FROM otp_tokens
         WHERE email = ? AND purpose = 'registration' AND used_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [email]
      );
      if (!record) {
        return res.status(400).json({ error: 'No active verification code found. Request a new code.' });
      }
      const expiresMs = parseSqlUtcMs(record.expires_at);
      if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [record.id]);
        return res.status(400).json({ error: 'Verification code has expired. Please request a new OTP.' });
      }
      if (Number(record.attempts || 0) >= Number(record.max_attempts || OTP_MAX_ATTEMPTS)) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [record.id]);
        return res.status(429).json({ error: 'Maximum verification attempts exceeded. Please request a new OTP.' });
      }

      const valid =
        verifyOtpHash(email, 'registration', otp_code, record.otp_hash) ||
        verifyOtpHash(`${user.id}:email:${user.email}`, 'registration', otp_code, record.otp_hash);
      if (!valid) {
        const nextAttempts = Number(record.attempts || 0) + 1;
        const maxAttempts = Number(record.max_attempts || OTP_MAX_ATTEMPTS);
        if (nextAttempts >= maxAttempts) {
          await execute(`UPDATE otp_tokens SET attempts = ?, used_at = datetime('now') WHERE id = ?`, [
            nextAttempts,
            record.id,
          ]);
          return res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
        }
        await execute('UPDATE otp_tokens SET attempts = ? WHERE id = ?', [nextAttempts, record.id]);
        return res.status(400).json({
          error: `Invalid verification code. ${maxAttempts - nextAttempts} attempt(s) remaining.`,
        });
      }

      await transaction(async (tx) => {
        await tx.execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [record.id]);
        await tx.execute(`UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`, [user.id]);
      });

      const refreshedUser = { ...user, is_email_verified: 1 };
      const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));
      const { token, jti } = signAccessToken(refreshedUser);
      await recordUserSession(user.id, jti, req);

      res.json({
        message: 'Email verified successfully',
        token,
        user: formatSafeUser(refreshedUser, memberships),
        memberships,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/resend-verification',
  otpSendLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('Valid email required')],
  validateRequest,
  async (req, res, next) => {
    try {
      const user = await queryOne('SELECT id, full_name, email, is_email_verified FROM users WHERE email = ?', [
        req.body.email,
      ]);
      if (!user) return res.status(404).json({ error: 'Account not found' });
      if (user.is_email_verified) return res.json({ message: 'Email is already verified' });

      const cooldown = await getCooldownRemainingSeconds(user.email, 'registration');
      if (cooldown > 0) {
        return res.status(429).json({
          error: `Please wait ${cooldown} seconds before requesting a new verification code.`,
          retryAfterSeconds: cooldown,
        });
      }

      const otpCode = generateOtpCode();
      const otpHash = hashOtpCode(user.email, 'registration', otpCode);
      const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

      await execute(
        `UPDATE otp_tokens SET used_at = datetime('now') WHERE email = ? AND purpose = 'registration' AND used_at IS NULL`,
        [user.email]
      );
      const insertRes = await execute(
        `INSERT INTO otp_tokens (email, user_id, purpose, otp_hash, max_attempts, ip_address, expires_at)
         VALUES (?, ?, 'registration', ?, ?, ?, ?)`,
        [user.email, user.id, otpHash, OTP_MAX_ATTEMPTS, req.ip || null, expiresAt]
      );

      const emailPayload = buildOtpVerificationEmail({
        fullName: user.full_name,
        otpCode,
        expiresMinutes: OTP_TTL_MINUTES,
        purposeLabel: 'account verification',
      });
      const mailResult = await sendMail({
        to: user.email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.delivered) {
        await execute(`DELETE FROM otp_tokens WHERE id = ?`, [insertRes.insertId]);
        return res.status(503).json({
          error:
            mailResult.reason === 'SMTP_AUTH_FAILED'
              ? 'Email delivery is temporarily unavailable. Please sign in or restart registration to receive an on-screen verification code.'
              : mailResult.error || 'Unable to deliver verification email right now.',
          code: mailResult.reason || 'EMAIL_DELIVERY_FAILED',
        });
      }

      res.json({
        message: `A new verification code has been sent to ${user.email}.`,
        expiresInSeconds: OTP_TTL_MINUTES * 60,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Preview Business Admin or Employee activation/invitation token before setting password
router.get('/activation-preview', async (req, res, next) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) return res.status(400).json({ error: 'Activation token is required' });

    const bizAdmin = await queryOne(
      `SELECT ba.id, ba.business_id, ba.user_id, ba.activation_expires_at, ba.status,
              b.name AS business_name, b.business_code, u.full_name, u.email
       FROM business_admins ba
       JOIN businesses b ON b.id = ba.business_id
       JOIN users u ON u.id = ba.user_id
       WHERE ba.activation_token = ? AND ba.status = 'pending_activation'`,
      [token]
    );
    if (bizAdmin) {
      if (bizAdmin.activation_expires_at && new Date(bizAdmin.activation_expires_at).getTime() < Date.now()) {
        return res.status(400).json({ error: 'This activation link has expired. Contact Platform Super Admin.' });
      }
      return res.json({
        type: 'business_admin',
        business_name: bizAdmin.business_name,
        business_code: bizAdmin.business_code,
        role_name: 'Business Admin',
        full_name: bizAdmin.full_name,
        email: bizAdmin.email,
      });
    }

    const empInvite = await queryOne(
      `SELECT ei.*, b.name AS business_name, b.business_code, r.name AS role_name
       FROM employee_invitations ei
       JOIN businesses b ON b.id = ei.business_id
       JOIN roles r ON r.id = ei.role_id
       WHERE ei.invite_token = ? AND ei.status = 'pending'`,
      [token]
    );
    if (empInvite) {
      if (empInvite.expires_at && new Date(empInvite.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ error: 'This employee invitation link has expired.' });
      }
      return res.json({
        type: 'employee',
        business_name: empInvite.business_name,
        business_code: empInvite.business_code,
        role_name: empInvite.role_name,
        full_name: empInvite.full_name,
        email: empInvite.email,
      });
    }

    return res.status(404).json({ error: 'Invalid or already used activation link' });
  } catch (err) {
    next(err);
  }
});

// Complete Business Admin or Employee account activation (profile image optional)
router.post(
  '/activate-account',
  avatarUpload.single('avatar'),
  validateOptionalAvatarUpload,
  [
    body('token').trim().notEmpty().withMessage('Activation token is required'),
    body('password').custom((val) => {
      const err = validatePasswordStrength(val);
      if (err) throw new Error(err);
      return true;
    }),
    body('confirm_password').custom((val, { req }) => {
      if (val !== req.body.password) throw new Error('Passwords do not match');
      return true;
    }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { token, password } = req.body;
      const passwordHash = await bcrypt.hash(password, 10);
      const avatarUrl = req.file ? `/uploads/avatars/${req.file.filename}` : null;

      const bizAdmin = await queryOne(
        `SELECT ba.*, b.status AS business_status, b.name AS business_name
         FROM business_admins ba
         JOIN businesses b ON b.id = ba.business_id
         WHERE ba.activation_token = ? AND ba.status = 'pending_activation'`,
        [token]
      );

      if (bizAdmin) {
        if (bizAdmin.activation_expires_at && new Date(bizAdmin.activation_expires_at).getTime() < Date.now()) {
          if (req.file?.path) removeUploadedFile(req.file.path);
          return res.status(400).json({ error: 'This activation link has expired' });
        }

        await transaction(async (tx) => {
          await tx.execute(
            `UPDATE users SET password_hash = ?, avatar_url = COALESCE(?, avatar_url), must_change_password = 0, is_email_verified = 1, is_active = 1, updated_at = datetime('now')
             WHERE id = ?`,
            [passwordHash, avatarUrl, bizAdmin.user_id]
          );
          await tx.execute(
            `UPDATE business_admins
             SET status = 'active', activated_at = datetime('now'), activation_token = NULL, updated_at = datetime('now')
             WHERE id = ?`,
            [bizAdmin.id]
          );
          await tx.execute(
            `UPDATE business_members SET status = 'active' WHERE business_id = ? AND user_id = ?`,
            [bizAdmin.business_id, bizAdmin.user_id]
          );
          if (bizAdmin.business_status === 'pending_activation') {
            await tx.execute(
              `UPDATE businesses SET status = 'active', updated_at = datetime('now') WHERE id = ?`,
              [bizAdmin.business_id]
            );
          }
        });

        await logAudit({
          businessId: bizAdmin.business_id,
          userId: bizAdmin.user_id,
          action: 'business_admin.activated',
          entityType: 'business_admin',
          entityId: bizAdmin.id,
          ipAddress: req.ip,
        });

        const user = await queryOne(
          `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                  must_change_password, is_email_verified, whatsapp_available, is_platform_admin, preferred_language, theme_preference
           FROM users WHERE id = ?`,
          [bizAdmin.user_id]
        );
        const { token: jwtToken, jti } = signAccessToken(user);
        await recordUserSession(user.id, jti, req);
        const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));

        return res.json({
          message: `Business Admin account activated for ${bizAdmin.business_name}.`,
          token: jwtToken,
          user: formatSafeUser(user, memberships),
          memberships,
        });
      }

      const empInvite = await queryOne(
        `SELECT ei.*, r.code AS role_code
         FROM employee_invitations ei
         JOIN roles r ON r.id = ei.role_id
         WHERE ei.invite_token = ? AND ei.status = 'pending'`,
        [token]
      );
      if (!empInvite) {
        if (req.file?.path) removeUploadedFile(req.file.path);
        return res.status(404).json({ error: 'Invalid or already used activation link' });
      }
      if (empInvite.expires_at && new Date(empInvite.expires_at).getTime() < Date.now()) {
        if (req.file?.path) removeUploadedFile(req.file.path);
        return res.status(400).json({ error: 'Invitation link has expired' });
      }

      const activatedUserId = await transaction(async (tx) => {
        let user = await tx.queryOne('SELECT id FROM users WHERE email = ?', [empInvite.email]);
        if (user) {
          await tx.execute(
            `UPDATE users SET password_hash = ?, avatar_url = COALESCE(?, avatar_url), must_change_password = 0, is_email_verified = 1, is_active = 1, updated_at = datetime('now') WHERE id = ?`,
            [passwordHash, avatarUrl, user.id]
          );
        } else {
          const uRes = await tx.execute(
            `INSERT INTO users (full_name, email, phone, avatar_url, password_hash, must_change_password, is_email_verified, is_active, is_platform_admin)
             VALUES (?, ?, ?, ?, ?, 0, 1, 1, 0)`,
            [empInvite.full_name, empInvite.email, empInvite.phone || '+250788000000', avatarUrl, passwordHash]
          );
          user = { id: uRes.insertId };
          await tx.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [user.id]);
        }

        const existingMember = await tx.queryOne(
          'SELECT id FROM business_members WHERE business_id = ? AND user_id = ?',
          [empInvite.business_id, user.id]
        );
        const allBranches = empInvite.role_code === 'manager' ? 1 : 0;
        if (!existingMember) {
          await tx.execute(
            `INSERT INTO business_members (business_id, user_id, role_id, assigned_branch_id, all_branches_access, job_title, status)
             VALUES (?, ?, ?, ?, ?, ?, 'active')`,
            [empInvite.business_id, user.id, empInvite.role_id, empInvite.branch_id, allBranches, empInvite.job_title || '']
          );
        } else {
          await tx.execute(
            `UPDATE business_members SET role_id = ?, assigned_branch_id = ?, status = 'active' WHERE id = ?`,
            [empInvite.role_id, empInvite.branch_id, existingMember.id]
          );
        }

        await tx.execute(
          `UPDATE employee_invitations SET status = 'accepted', accepted_at = datetime('now') WHERE id = ?`,
          [empInvite.id]
        );
        await tx.execute(
          `UPDATE invitations SET status = 'accepted' WHERE invite_token = ?`,
          [token]
        );
        return user.id;
      });

      await logAudit({
        businessId: empInvite.business_id,
        userId: activatedUserId,
        action: 'employee.activated',
        entityType: 'employee_invitation',
        entityId: empInvite.id,
        ipAddress: req.ip,
      });

      const user = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [activatedUserId]
      );
      const { token: jwtToken, jti } = signAccessToken(user);
      await recordUserSession(user.id, jti, req);
      const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));

      res.json({
        message: 'Employee account activated.',
        token: jwtToken,
        user: formatSafeUser(user, memberships),
        memberships,
      });
    } catch (err) {
      if (req.file?.path) removeUploadedFile(req.file.path);
      next(err);
    }
  }
);

router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;

      // Per-account brute-force protection: check failed attempts in last 15 minutes
      const lockoutWindow = new Date(Date.now() - 15 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');
      const recentFailed = await queryOne(
        `SELECT COUNT(*) AS cnt
         FROM login_attempts
         WHERE email = ? AND was_successful = 0 AND created_at >= ?`,
        [email, lockoutWindow]
      );
      if (Number(recentFailed?.cnt || 0) >= 8) {
        recordMonitoringEvent({
          severity: 'warning',
          category: 'security',
          module: 'auth:login',
          message: `Brute-force lockout triggered for ${maskEmail(email)} after 8+ failed login attempts from IP ${req.ip}.`,
          meta: { ip: req.ip, email: maskEmail(email) },
          notifySuperAdmins: true,
        }).catch(() => {});
        return res.status(429).json({
          error: 'Too many failed sign-in attempts for this account. Please wait 15 minutes or reset your password.',
          code: 'ACCOUNT_LOGIN_LOCKED',
        });
      }

      const user = await queryOne('SELECT * FROM users WHERE email = ?', [email]);
      const valid = user ? await bcrypt.compare(password, user.password_hash) : false;

      if (!user || !valid) {
        await execute(
          'INSERT INTO login_attempts (email, ip_address, was_successful, user_agent) VALUES (?, ?, 0, ?)',
          [email, req.ip || 'unknown', String(req.headers['user-agent'] || '').slice(0, 250)]
        );
        return res.status(401).json({ error: 'Incorrect email address or password. Please try again.' });
      }
      if (!user.is_active) {
        return res.status(403).json({ error: 'Your account has been deactivated. Contact support for help.' });
      }

      const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));
      if (!user.is_platform_admin && !user.is_email_verified && memberships.length === 0) {
        return res.status(403).json({
          error: 'Your account still needs Email OTP verification before you can sign in.',
          code: 'ACCOUNT_VERIFICATION_REQUIRED',
          pending_token: buildPendingRegistrationToken(user),
          masked_email: maskEmail(user.email),
          channels: getVerificationChannelsAvailability(),
        });
      }

      const { token, jti } = signAccessToken(user);
      await Promise.all([
        execute(
          'INSERT INTO login_attempts (email, ip_address, was_successful, user_agent) VALUES (?, ?, 1, ?)',
          [email, req.ip || 'unknown', String(req.headers['user-agent'] || '').slice(0, 250)]
        ),
        execute(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`, [user.id]),
        recordUserSession(user.id, jti, req),
        logAudit({
          userId: user.id,
          action: 'user.login',
          entityType: 'user',
          entityId: user.id,
          ipAddress: req.ip,
        }),
      ]);
      const safeUser = formatSafeUser(user, memberships);

      res.json({ token, user: safeUser, memberships });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/firebase-google', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      return res.status(401).json({ error: 'Firebase Google ID token is required' });
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const uid = String(decoded.uid || '').trim();
    const email = String(decoded.email || '').trim().toLowerCase();
    if (!uid || !email) {
      return res.status(400).json({ error: 'Google account did not return a verified email address' });
    }

    const fullName = String(decoded.name || email.split('@')[0] || 'BizTrade User').trim();
    const avatarUrl = decoded.picture ? String(decoded.picture) : null;

    let user = null;
    if (getDialect() === 'postgres') {
      const synced = await getOrCreateFirebaseUser({ uid, email, fullName, avatarUrl });
      if (synced?.id) {
        user = await queryOne('SELECT * FROM users WHERE id = ?', [synced.id]);
      }
    }

    if (!user) {
      user = await queryOne('SELECT * FROM users WHERE email = ?', [email]);
      if (!user) {
        const resInsert = await execute(
          `INSERT INTO users (full_name, email, phone, password_hash, avatar_url, is_email_verified, is_active, is_platform_admin)
           VALUES (?, ?, '+250000000000', '!firebase-oauth-managed!', ?, 1, 1, 0)`,
          [fullName, email, avatarUrl]
        );
        user = await queryOne('SELECT * FROM users WHERE id = ?', [resInsert.insertId]);
      }
    }

    if (!user) {
      return res.status(500).json({ error: 'Failed to provision user account' });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact support for help.' });
    }

    const memberships = await getUserMemberships(user.id, Boolean(user.is_platform_admin));
    const { token, jti } = signAccessToken(user);

    await Promise.all([
      execute(
        'INSERT INTO login_attempts (email, ip_address, was_successful, user_agent) VALUES (?, ?, 1, ?)',
        [email, req.ip || 'unknown', String(req.headers['user-agent'] || '').slice(0, 250)]
      ),
      execute(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`, [user.id]),
      recordUserSession(user.id, jti, req),
      logAudit({
        userId: user.id,
        action: 'user.login_google',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      }),
    ]);

    return res.json({
      token,
      user: formatSafeUser(user, memberships),
      memberships,
    });
  } catch (err) {
    if (err?.code && String(err.code).startsWith('auth/')) {
      return res.status(401).json({ error: 'Invalid or expired Google Sign-In session. Please try again.' });
    }
    return next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    markJtiRevoked(req.tokenJti);
    await execute('UPDATE user_sessions SET is_revoked = 1 WHERE token_jti = ?', [req.tokenJti]);
    res.json({ message: 'Signed out cleanly' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const [memberships, sessions, loginHistory] = await Promise.all([
      getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin)),
      query(
        `SELECT id, token_jti, device_info, ip_address, is_revoked, created_at, expires_at
         FROM user_sessions WHERE user_id = ? ORDER BY id DESC LIMIT 12`,
        [req.user.id]
      ),
      query(
        `SELECT ip_address, was_successful, user_agent, created_at
         FROM login_attempts WHERE email = ? ORDER BY id DESC LIMIT 10`,
        [req.user.email]
      ),
    ]);

    res.json({
      user: formatSafeUser(req.user, memberships),
      memberships,
      sessions: sessions.map((s) => ({
        ...s,
        is_current: s.token_jti === req.tokenJti,
        token_jti: undefined,
      })),
      loginHistory,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/avatar',
  authenticate,
  avatarUpload.single('avatar'),
  requireValidAvatarUpload,
  async (req, res, next) => {
    try {
      const previousAvatar = req.user.avatar_url;
      const avatarUrl = `/uploads/avatars/${req.file.filename}`;
      await execute(
        `UPDATE users SET avatar_url = ?, updated_at = datetime('now') WHERE id = ?`,
        [avatarUrl, req.user.id]
      );
      invalidateUserAuthCache(req.user.id);
      if (previousAvatar && previousAvatar !== avatarUrl) {
        removeUploadedFile(previousAvatar);
      }

      const updated = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available,
                is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [req.user.id]
      );
      const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));

      await logAudit({
        userId: req.user.id,
        action: 'user.avatar_updated',
        entityType: 'user',
        entityId: req.user.id,
        ipAddress: req.ip,
      });

      res.json({
        message: 'Profile image updated successfully',
        avatar_url: avatarUrl,
        user: formatSafeUser(updated, memberships),
      });
    } catch (err) {
      if (req.file?.path) removeUploadedFile(req.file.path);
      next(err);
    }
  }
);

router.delete('/avatar', authenticate, async (req, res, next) => {
  try {
    const previousAvatar = req.user.avatar_url;
    await execute(`UPDATE users SET avatar_url = NULL, updated_at = datetime('now') WHERE id = ?`, [req.user.id]);
    invalidateUserAuthCache(req.user.id);
    if (previousAvatar) {
      removeUploadedFile(previousAvatar);
    }

    const updated = await queryOne(
      `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
              must_change_password, is_email_verified, whatsapp_available,
              is_active, is_platform_admin, preferred_language, theme_preference
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));

    await logAudit({
      userId: req.user.id,
      action: 'user.avatar_removed',
      entityType: 'user',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.json({
      message: 'Profile photo removed. Default initials avatar restored.',
      user: formatSafeUser(updated, memberships),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/forgot-password',
  otpSendLimiter,
  [body('email').isEmail().normalizeEmail().withMessage('Valid email required')],
  validateRequest,
  async (req, res, next) => {
    try {
      const { email } = req.body;
      const user = await queryOne('SELECT id, full_name, email FROM users WHERE email = ?', [email]);
      if (user) {
        const token = crypto.randomBytes(24).toString('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        await execute(
          'INSERT INTO password_resets (user_id, reset_token, expires_at) VALUES (?, ?, ?)',
          [user.id, token, expiresAt]
        );
        const resetMail = buildPasswordResetEmail({
          fullName: user.full_name,
          resetToken: token,
          expiresMinutes: 60,
        });
        const mailResult = await sendMail({
          to: email,
          subject: resetMail.subject,
          text: resetMail.text,
          html: resetMail.html,
        });
        if (!mailResult.delivered) {
          await execute('DELETE FROM password_resets WHERE reset_token = ?', [token]);
          return res.status(503).json({
            error: 'Password recovery email is temporarily unavailable. Please try again shortly or contact your workspace administrator.',
            code: mailResult.reason || 'EMAIL_DELIVERY_FAILED',
          });
        }
      }
      res.json({
        message: 'If an account matches that email, password recovery instructions have been sent to the inbox.',
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reset-password',
  [
    body('reset_token').trim().notEmpty().withMessage('Reset token is required'),
    body('new_password').custom((val) => {
      const err = validatePasswordStrength(val);
      if (err) throw new Error(err);
      return true;
    }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { reset_token, new_password } = req.body;
      const record = await queryOne(
        'SELECT * FROM password_resets WHERE reset_token = ? AND used_at IS NULL',
        [reset_token]
      );
      if (!record || new Date(record.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ error: 'Invalid or expired reset token' });
      }
      const hash = await bcrypt.hash(new_password, 10);
      await execute(
        `UPDATE users SET password_hash = ?, must_change_password = 0, is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`,
        [hash, record.user_id]
      );
      await execute(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ?`, [record.id]);
      await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?', [record.user_id]);
      invalidateUserAuthCache(record.user_id, '');

      res.json({ message: 'Password updated successfully. Please sign in.' });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/change-password',
  authenticate,
  [
    body('current_password').notEmpty().withMessage('Current password is required'),
    body('new_password').custom((val) => {
      const err = validatePasswordStrength(val);
      if (err) throw new Error(err);
      return true;
    }),
    body('confirm_password').custom((val, { req }) => {
      if (val !== req.body.new_password) throw new Error('New password and confirmation do not match');
      return true;
    }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { current_password, new_password } = req.body;
      const user = await queryOne('SELECT id, password_hash, must_change_password FROM users WHERE id = ?', [req.user.id]);
      const match = await bcrypt.compare(current_password, user.password_hash);
      if (!match) {
        return res.status(400).json({ error: 'Current password is incorrect' });
      }
      if (current_password === new_password) {
        return res.status(400).json({ error: 'New password must be different from your current password' });
      }
      const newHash = await bcrypt.hash(new_password, 10);

      await transaction(async (tx) => {
        await tx.execute(
          `UPDATE users
           SET password_hash = ?, must_change_password = 0,
               is_email_verified = CASE WHEN ? = 1 THEN 1 ELSE is_email_verified END,
               updated_at = datetime('now')
           WHERE id = ?`,
          [newHash, user.must_change_password ? 1 : 0, req.user.id]
        );

        if (user.must_change_password) {
          const pendingAdmins = await tx.query(
            `SELECT ba.id, ba.business_id, b.status AS business_status
             FROM business_admins ba
             JOIN businesses b ON b.id = ba.business_id
             WHERE ba.user_id = ? AND ba.status = 'pending_activation'`,
            [req.user.id]
          );
          for (const pa of pendingAdmins) {
            await tx.execute(
              `UPDATE business_admins
               SET status = 'active', activated_at = datetime('now'), activation_token = NULL, updated_at = datetime('now')
               WHERE id = ?`,
              [pa.id]
            );
            await tx.execute(
              `UPDATE business_members SET status = 'active' WHERE business_id = ? AND user_id = ?`,
              [pa.business_id, req.user.id]
            );
            if (pa.business_status === 'pending_activation') {
              await tx.execute(
                `UPDATE businesses SET status = 'active', updated_at = datetime('now') WHERE id = ?`,
                [pa.business_id]
              );
            }
          }
        }
      });

      await logAudit({
        userId: req.user.id,
        action: 'user.password_changed',
        entityType: 'user',
        entityId: req.user.id,
        ipAddress: req.ip,
      });

      invalidateUserAuthCache(req.user.id);

      const updated = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available,
                is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [req.user.id]
      );
      const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));

      res.json({
        message: 'Password changed successfully',
        user: formatSafeUser(updated, memberships),
        memberships,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/profile',
  authenticate,
  [
    body('full_name').optional().trim().isLength({ min: 2, max: 140 }).withMessage('Full name must be at least 2 characters'),
    body('phone').optional().trim().matches(/^\+?[0-9\s-]{8,20}$/).withMessage('Valid phone number is required'),
    body('bio').optional().trim().isLength({ max: 500 }),
    body('location').optional().trim().isLength({ max: 160 }),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { full_name, phone, bio, location, privacy_settings, preferred_language, whatsapp_available } = req.body;
      let normalizedPhone = null;
      if (phone !== undefined && phone !== null && String(phone).trim() !== '') {
        const phoneCheck = normalizePhoneE164(phone);
        if (!phoneCheck.valid) {
          return res.status(422).json({ error: phoneCheck.error, code: 'INVALID_PHONE_NUMBER' });
        }
        const conflict = await queryOne('SELECT id FROM users WHERE phone = ? AND id != ?', [
          phoneCheck.e164,
          req.user.id,
        ]);
        if (conflict) {
          return res.status(409).json({ error: 'This phone number is already used by another account.' });
        }
        normalizedPhone = phoneCheck.e164;
      }

      const currentPrivacy = parseJsonSafe(req.user.privacy_settings_json, {
        profile_visibility: 'workspace',
        show_online_status: true,
        activity_tracking: true,
      });
      const nextPrivacy = privacy_settings && typeof privacy_settings === 'object'
        ? {
            profile_visibility: ['public', 'workspace', 'private'].includes(privacy_settings.profile_visibility)
              ? privacy_settings.profile_visibility
              : currentPrivacy.profile_visibility,
            show_online_status: privacy_settings.show_online_status !== undefined ? Boolean(privacy_settings.show_online_status) : currentPrivacy.show_online_status,
            activity_tracking: privacy_settings.activity_tracking !== undefined ? Boolean(privacy_settings.activity_tracking) : currentPrivacy.activity_tracking,
          }
        : currentPrivacy;

      const waFlag = whatsapp_available !== undefined ? (whatsapp_available ? 1 : 0) : null;

      await execute(
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             phone = COALESCE(?, phone),
             bio = ?,
             location = ?,
             privacy_settings_json = ?,
             preferred_language = COALESCE(?, preferred_language),
             whatsapp_available = COALESCE(?, whatsapp_available),
             updated_at = datetime('now')
         WHERE id = ?`,
        [
          full_name?.trim() || null,
          normalizedPhone,
          bio !== undefined ? String(bio).trim() : req.user.bio || '',
          location !== undefined ? String(location).trim() : req.user.location || '',
          JSON.stringify(nextPrivacy),
          preferred_language && ['en', 'rw', 'fr'].includes(preferred_language) ? preferred_language : null,
          waFlag,
          req.user.id,
        ]
      );
      invalidateUserAuthCache(req.user.id);

      const updated = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available,
                is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [req.user.id]
      );
      const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));

      await logAudit({
        userId: req.user.id,
        action: 'user.profile_updated',
        entityType: 'user',
        entityId: req.user.id,
        ipAddress: req.ip,
      });

      res.json({
        message: 'Profile information updated successfully.',
        user: formatSafeUser(updated, memberships),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/request-email-change',
  authenticate,
  otpSendLimiter,
  [
    body('new_email').isEmail().normalizeEmail().withMessage('Valid new email address is required'),
    body('current_password').notEmpty().withMessage('Current password is required to change your email'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { new_email, current_password } = req.body;
      const user = await queryOne('SELECT id, full_name, email, password_hash FROM users WHERE id = ?', [req.user.id]);
      const valid = user ? await bcrypt.compare(current_password, user.password_hash) : false;
      if (!valid) {
        return res.status(403).json({ error: 'Current password verification failed.' });
      }
      if (new_email === user.email) {
        return res.status(400).json({ error: 'New email address must differ from your current email.' });
      }
      const taken = await queryOne('SELECT id FROM users WHERE email = ? AND id != ?', [new_email, req.user.id]);
      if (taken) {
        return res.status(409).json({ error: 'This email address is already registered to another account.' });
      }

      const cooldown = await getCooldownRemainingSeconds(new_email, 'email_change');
      if (cooldown > 0) {
        return res.status(429).json({
          error: `Please wait ${cooldown} seconds before requesting another email change code.`,
          retryAfterSeconds: cooldown,
        });
      }

      const otpCode = generateOtpCode();
      const otpHash = hashOtpCode(new_email, 'email_change', otpCode);
      const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

      await execute(
        `UPDATE otp_tokens SET used_at = datetime('now') WHERE email = ? AND purpose = 'email_change' AND used_at IS NULL`,
        [new_email]
      );
      const insertRes = await execute(
        `INSERT INTO otp_tokens (email, user_id, purpose, otp_hash, max_attempts, ip_address, expires_at)
         VALUES (?, ?, 'email_change', ?, ?, ?, ?)`,
        [new_email, req.user.id, otpHash, OTP_MAX_ATTEMPTS, req.ip || null, expiresAt]
      );

      const emailPayload = buildOtpVerificationEmail({
        fullName: user.full_name,
        otpCode,
        expiresMinutes: OTP_TTL_MINUTES,
        purposeLabel: 'email address update',
      });
      const mailResult = await sendMail({
        to: new_email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.delivered) {
        if (isOtpPreviewFallbackEnabled()) {
          await execute('UPDATE otp_tokens SET provider_message_id = ? WHERE id = ?', [
            'preview-fallback',
            insertRes.insertId,
          ]);
          const expiresInSeconds = OTP_TTL_MINUTES * 60;
          emitToUser(req.user.id, 'otp:issued', {
            purpose: 'email_change',
            channel: 'email',
            deliveryMode: 'preview',
            expiresInSeconds,
            serverTimeMs: Date.now(),
          });
          return res.json({
            sent: true,
            delivery_mode: 'preview',
            devOtpPreview: otpCode,
            message: `Your 6-digit email change code is ready below (valid for ${OTP_TTL_MINUTES} minutes).`,
            expiresInSeconds,
            resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
            serverTimeMs: Date.now(),
          });
        }
        await execute(`DELETE FROM otp_tokens WHERE id = ?`, [insertRes.insertId]);
        return res.status(503).json({
          error: mailResult.error || 'Unable to deliver verification email to the new address.',
          code: mailResult.reason || 'EMAIL_DELIVERY_FAILED',
        });
      }

      if (mailResult.messageId) {
        await execute('UPDATE otp_tokens SET provider_message_id = ? WHERE id = ?', [
          String(mailResult.messageId).slice(0, 180),
          insertRes.insertId,
        ]);
      }

      const expiresInSeconds = OTP_TTL_MINUTES * 60;
      emitToUser(req.user.id, 'otp:issued', {
        purpose: 'email_change',
        channel: 'email',
        deliveryMode: 'email',
        expiresInSeconds,
        serverTimeMs: Date.now(),
      });

      res.json({
        sent: true,
        delivery_mode: 'email',
        message: `A 6-digit verification OTP has been sent to ${new_email}.`,
        expiresInSeconds,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        serverTimeMs: Date.now(),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/verify-email-change',
  authenticate,
  otpVerifyLimiter,
  [
    body('new_email').isEmail().normalizeEmail().withMessage('Valid new email required'),
    body('otp_code').trim().matches(/^\d{6}$/).withMessage('6-digit OTP code required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { new_email, otp_code } = req.body;
      const reqRow = await queryOne(
        `SELECT * FROM otp_tokens
         WHERE user_id = ? AND email = ? AND purpose = 'email_change' AND used_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [req.user.id, new_email]
      );
      if (!reqRow) {
        return res.status(400).json({ error: 'No active verification code found. Please request a new OTP.' });
      }
      const expiresMs = parseSqlUtcMs(reqRow.expires_at);
      if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [reqRow.id]);
        return res.status(400).json({ error: 'Verification code expired. Please request a new OTP.' });
      }
      if (Number(reqRow.attempts || 0) >= Number(reqRow.max_attempts || OTP_MAX_ATTEMPTS)) {
        await execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [reqRow.id]);
        return res.status(429).json({ error: 'Maximum verification attempts reached. Request a new code.' });
      }
      if (!verifyOtpHash(new_email, 'email_change', otp_code, reqRow.otp_hash)) {
        const nextAttempts = Number(reqRow.attempts || 0) + 1;
        await execute('UPDATE otp_tokens SET attempts = ? WHERE id = ?', [nextAttempts, reqRow.id]);
        return res.status(400).json({ error: 'Invalid verification code.' });
      }

      const taken = await queryOne('SELECT id FROM users WHERE email = ? AND id != ?', [new_email, req.user.id]);
      if (taken) {
        return res.status(409).json({ error: 'This email address is already in use.' });
      }

      await transaction(async (tx) => {
        await tx.execute(`UPDATE otp_tokens SET used_at = datetime('now') WHERE id = ?`, [reqRow.id]);
        await tx.execute(`UPDATE users SET email = ?, is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`, [
          new_email,
          req.user.id,
        ]);
      });
      invalidateUserAuthCache(req.user.id);

      await logAudit({
        userId: req.user.id,
        action: 'user.email_changed',
        entityType: 'user',
        entityId: req.user.id,
        changes: { new_email },
        ipAddress: req.ip,
      });

      const updated = await queryOne(
        `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
                must_change_password, is_email_verified, whatsapp_available,
                is_active, is_platform_admin, preferred_language, theme_preference
         FROM users WHERE id = ?`,
        [req.user.id]
      );
      const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));
      res.json({
        message: 'Email address verified and updated successfully.',
        user: formatSafeUser(updated, memberships),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/preferences', authenticate, async (req, res, next) => {
  try {
    const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));
    const notifPrefs = await queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [req.user.id]);
    const formatted = formatSafeUser(req.user, memberships);
    res.json({
      dashboard_preferences: formatted.dashboard_preferences,
      theme_preference: formatted.theme_preference,
      preferred_language: formatted.preferred_language || 'en',
      privacy_settings: formatted.privacy_settings,
      notification_preferences: notifPrefs || {},
    });
  } catch (err) {
    next(err);
  }
});

router.put('/preferences', authenticate, async (req, res, next) => {
  try {
    const { dashboard_preferences, theme_preference, preferred_language } = req.body;
    const currentPrefs = parseJsonSafe(req.user.dashboard_preferences_json, {
      density: 'comfortable',
      default_tab: 'overview',
      widgets: {
        sales_kpis: true,
        finance_summary: true,
        daily_chart: true,
        top_products: true,
        branch_performance: true,
        audit_activity: true,
        payroll_summary: true,
      },
    });

    const nextPrefs = dashboard_preferences && typeof dashboard_preferences === 'object'
      ? {
          density: ['compact', 'comfortable'].includes(dashboard_preferences.density)
            ? dashboard_preferences.density
            : currentPrefs.density,
          default_tab: String(dashboard_preferences.default_tab || currentPrefs.default_tab || 'overview').slice(0, 40),
          widgets: {
            ...(currentPrefs.widgets || {}),
            ...(dashboard_preferences.widgets && typeof dashboard_preferences.widgets === 'object'
              ? Object.fromEntries(
                  Object.entries(dashboard_preferences.widgets).map(([k, v]) => [k, Boolean(v)])
                )
              : {}),
          },
        }
      : currentPrefs;

    const validTheme = theme_preference && ['light', 'dark'].includes(theme_preference) ? theme_preference : null;
    const validLanguage = preferred_language && ['en', 'rw', 'fr'].includes(preferred_language) ? preferred_language : null;

    await execute(
      `UPDATE users
       SET dashboard_preferences_json = ?,
           theme_preference = COALESCE(?, theme_preference),
           preferred_language = COALESCE(?, preferred_language),
           updated_at = datetime('now')
       WHERE id = ?`,
      [JSON.stringify(nextPrefs), validTheme, validLanguage, req.user.id]
    );
    invalidateUserAuthCache(req.user.id);

    const updated = await queryOne(
      `SELECT id, full_name, email, phone, avatar_url, bio, location, privacy_settings_json, dashboard_preferences_json,
              must_change_password, is_email_verified, whatsapp_available,
              is_active, is_platform_admin, preferred_language, theme_preference
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    const memberships = await getUserMemberships(req.user.id, Boolean(req.user.is_platform_admin));

    res.json({
      message: 'Dashboard and interface preferences saved.',
      dashboard_preferences: nextPrefs,
      user: formatSafeUser(updated, memberships),
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:id', authenticate, async (req, res, next) => {
  try {
    const sess = await queryOne('SELECT id, token_jti FROM user_sessions WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user.id,
    ]);
    if (!sess) return res.status(404).json({ error: 'Session not found' });
    if (sess.token_jti === req.tokenJti) {
      return res.status(400).json({ error: 'Use Sign Out to end your current session.' });
    }
    markJtiRevoked(sess.token_jti);
    await execute('UPDATE user_sessions SET is_revoked = 1 WHERE id = ? AND user_id = ?', [sess.id, req.user.id]);
    res.json({ message: 'Session revoked cleanly' });
  } catch (err) {
    next(err);
  }
});

router.post('/sessions/revoke-others', authenticate, async (req, res, next) => {
  try {
    invalidateUserAuthCache(req.user.id, req.tokenJti);
    await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ? AND token_jti != ?', [
      req.user.id,
      req.tokenJti,
    ]);
    res.json({ message: 'All other active sessions have been signed out.' });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/whatsapp-availability',
  authenticate,
  [body('whatsapp_available').isBoolean().withMessage('Availability flag must be true or false')],
  validateRequest,
  async (req, res, next) => {
    try {
      const available = Boolean(req.body.whatsapp_available);
      await execute(
        `UPDATE users
         SET whatsapp_available = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
        [available ? 1 : 0, req.user.id]
      );
      invalidateUserAuthCache(req.user.id);
      res.json({
        message: available
          ? 'Your registered phone number is now marked as available on WhatsApp.'
          : 'Your registered phone number is marked as not available on WhatsApp.',
        whatsapp_available: available,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/theme',
  authenticate,
  [
    body('theme_preference')
      .trim()
      .isIn(['light', 'dark'])
      .withMessage('Theme preference must be light or dark'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { theme_preference } = req.body;
      await execute(
        `UPDATE users SET theme_preference = ?, updated_at = datetime('now') WHERE id = ?`,
        [theme_preference, req.user.id]
      );
      invalidateUserAuthCache(req.user.id);
      res.json({
        message: 'Theme preference saved',
        theme_preference,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/language',
  authenticate,
  [
    body('preferred_language')
      .trim()
      .isIn(['en', 'rw', 'fr'])
      .withMessage('Language preference must be en, rw, or fr'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { preferred_language } = req.body;
      await execute(
        `UPDATE users SET preferred_language = ?, updated_at = datetime('now') WHERE id = ?`,
        [preferred_language, req.user.id]
      );
      invalidateUserAuthCache(req.user.id);
      res.json({
        message: 'Language preference saved',
        preferred_language,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
