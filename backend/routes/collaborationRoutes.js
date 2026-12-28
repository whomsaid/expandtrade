import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { body } from 'express-validator';
import { execute, query, queryOne, roundMoney, transaction } from '../config/db.js';
import { authenticate, invalidateUserAuthCache, requirePlatformAdmin, requireProfileImage } from '../middleware/auth.js';
import { invalidateBusinessTenantCache, requireBusiness, requireBusinessOrPlatformAdmin, requirePermission } from '../middleware/tenant.js';
import { cleanupMulterFiles, imageUpload, platformLogoUpload, removeUploadedFile, verifyFileNonEmpty, verifyImageSignature, verifyPlatformLogoFile } from '../middleware/upload.js';
import { validateRequest } from '../middleware/errorHandler.js';
import { createNotification, emitToBusiness, logAudit } from '../services/auditService.js';
import {
  chatWithBusinessAssistant,
  queryBusinessAssistant,
  searchGroundedQuery,
} from '../services/aiService.js';
import {
  buildInvitationEmail,
  buildNotificationEmail,
  buildPasswordResetEmail,
  sendMail,
  verifySmtpConnection,
} from '../services/mailService.js';
import { getCached, getOrCompute, invalidateCache, invalidatePrefix, setCached } from '../services/cacheService.js';
import { createBackgroundJob, updateBackgroundJob } from '../services/jobService.js';
import { getSeederStatus, purgeTestSeeder, runTestSeeder, updateSeederConfig } from '../services/seederService.js';
import { getBranchOverviewMetrics } from './businessRoutes.js';
import { isTruthyFlag, normalizePhoneE164 } from '../utils/phone.js';

const router = express.Router();

// ================= TASKS & INTERNAL COMMUNICATION =================
router.get('/tasks', authenticate, requireBusiness, requirePermission('tasks.view'), async (req, res, next) => {
  try {
    const tasks = await query(
      `SELECT t.*, b.name AS branch_name, u1.full_name AS assigned_to_name, u1.avatar_url AS assigned_to_avatar,
              u2.full_name AS created_by_name, u2.avatar_url AS created_by_avatar
       FROM tasks t
       LEFT JOIN branches b ON b.id = t.branch_id
       LEFT JOIN users u1 ON u1.id = t.assigned_to_user_id
       LEFT JOIN users u2 ON u2.id = t.created_by_user_id
       WHERE t.business_id = ?
       ORDER BY t.id DESC LIMIT 150`,
      [req.businessId]
    );
    if (tasks.length > 0) {
      const ids = tasks.map((t) => t.id);
      const placeholders = ids.map(() => '?').join(',');
      const allComments = await query(
        `SELECT tc.*, u.full_name AS author_name, u.avatar_url AS author_avatar
         FROM task_comments tc JOIN users u ON u.id = tc.user_id
         WHERE tc.task_id IN (${placeholders}) ORDER BY tc.id DESC`,
        ids
      );
      const byTask = new Map();
      for (const c of allComments) {
        if (!byTask.has(c.task_id)) byTask.set(c.task_id, []);
        byTask.get(c.task_id).push(c);
      }
      for (const t of tasks) {
        t.comments = byTask.get(t.id) || [];
      }
    }
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/tasks',
  authenticate,
  requireBusiness,
  requirePermission('tasks.manage'),
  [body('title').trim().notEmpty().withMessage('Task title required')],
  validateRequest,
  async (req, res, next) => {
    try {
      const { title, description = '', assigned_to_user_id = null, branch_id = null, priority = 'medium', deadline = null } = req.body;
      const r = await execute(
        `INSERT INTO tasks (business_id, branch_id, title, description, assigned_to_user_id, created_by_user_id, priority, deadline)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.businessId, branch_id || req.branchId, title.trim(), description, assigned_to_user_id || null, req.user.id, priority, deadline]
      );
      if (assigned_to_user_id) {
        await createNotification({
          businessId: req.businessId,
          userId: Number(assigned_to_user_id),
          eventType: 'task_assigned',
          title: 'New Task Assigned',
          message: `You were assigned: ${title.trim()}`,
          relatedUrl: '/app/tasks',
        });
      }
      emitToBusiness(req.businessId, 'task:updated', { taskId: r.insertId });
      res.status(201).json({ id: r.insertId, message: 'Task created' });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/tasks/:id', authenticate, requireBusiness, requirePermission('tasks.view'), async (req, res, next) => {
  try {
    const task = await queryOne('SELECT * FROM tasks WHERE id = ? AND business_id = ?', [req.params.id, req.businessId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    const { status, priority } = req.body;
    await execute(
      `UPDATE tasks SET status = COALESCE(?, status), priority = COALESCE(?, priority), updated_at = datetime('now') WHERE id = ?`,
      [status || null, priority || null, task.id]
    );
    emitToBusiness(req.businessId, 'task:updated', { taskId: task.id, status });
    res.json({ message: 'Task updated' });
  } catch (err) {
    next(err);
  }
});

router.post('/tasks/:id/comments', authenticate, requireBusiness, requirePermission('tasks.view'), async (req, res, next) => {
  try {
    const { comment } = req.body;
    if (!comment?.trim()) return res.status(400).json({ error: 'Comment required' });
    const task = await queryOne('SELECT id FROM tasks WHERE id = ? AND business_id = ?', [req.params.id, req.businessId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    await execute('INSERT INTO task_comments (task_id, user_id, comment) VALUES (?, ?, ?)', [task.id, req.user.id, comment.trim()]);
    res.status(201).json({ message: 'Comment posted' });
  } catch (err) {
    next(err);
  }
});

router.get('/announcements', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const announcements = await query(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a LEFT JOIN users u ON u.id = a.author_user_id
       WHERE a.business_id = ? ORDER BY a.id DESC LIMIT 30`,
      [req.businessId]
    );
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', authenticate, requireBusiness, requirePermission('tasks.manage'), async (req, res, next) => {
  try {
    const { title, body: msgBody } = req.body;
    if (!title?.trim() || !msgBody?.trim()) return res.status(400).json({ error: 'Title and message body required' });
    const r = await execute(
      'INSERT INTO announcements (business_id, branch_id, title, body, author_user_id) VALUES (?, ?, ?, ?, ?)',
      [req.businessId, req.branchId, title.trim(), msgBody.trim(), req.user.id]
    );
    emitToBusiness(req.businessId, 'announcement:created', { id: r.insertId, title });
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    next(err);
  }
});

const MSG_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeMsgIsoDate(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!MSG_ISO_DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  return s;
}

function addMsgUtcDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

router.get('/messages/colleagues', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const colleagues = await query(
      `SELECT u.id AS user_id, u.full_name, u.avatar_url, b.name AS branch_name
       FROM business_members bm
       JOIN users u ON u.id = bm.user_id
       LEFT JOIN branches b ON b.id = bm.assigned_branch_id
       WHERE bm.business_id = ? AND bm.status = 'active' AND u.id != ?
       ORDER BY u.full_name ASC`,
      [req.businessId, req.user.id]
    );
    res.json({ colleagues });
  } catch (err) {
    next(err);
  }
});

router.get('/messages', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const rawFrom = typeof req.query.date_from === 'string' ? req.query.date_from.trim() : '';
    const rawTo = typeof req.query.date_to === 'string' ? req.query.date_to.trim() : '';
    if (rawFrom && !normalizeMsgIsoDate(rawFrom)) {
      return res.status(400).json({ error: 'Invalid date_from parameter. Use YYYY-MM-DD format.' });
    }
    if (rawTo && !normalizeMsgIsoDate(rawTo)) {
      return res.status(400).json({ error: 'Invalid date_to parameter. Use YYYY-MM-DD format.' });
    }

    const where = [
      'm.business_id = ?',
      '(m.recipient_user_id IS NULL OR m.recipient_user_id = ? OR m.sender_user_id = ?)',
    ];
    const params = [req.businessId, req.user.id, req.user.id];

    let dateFrom = normalizeMsgIsoDate(rawFrom);
    let dateTo = normalizeMsgIsoDate(rawTo);
    if (dateFrom && dateTo && dateFrom > dateTo) {
      const tmp = dateFrom;
      dateFrom = dateTo;
      dateTo = tmp;
    }
    if (dateFrom) {
      where.push('m.created_at >= ?');
      params.push(`${dateFrom} 00:00:00`);
    }
    if (dateTo) {
      where.push('m.created_at < ?');
      params.push(`${addMsgUtcDays(dateTo, 1)} 00:00:00`);
    }

    const channelType = typeof req.query.channel_type === 'string' ? req.query.channel_type.trim() : '';
    if (channelType === 'general') {
      where.push('m.recipient_user_id IS NULL');
    } else if (channelType === 'direct') {
      where.push('m.recipient_user_id IS NOT NULL');
    }

    const colleagueId = req.query.recipient_user_id ? Number(req.query.recipient_user_id) : null;
    if (colleagueId && Number.isInteger(colleagueId) && colleagueId > 0) {
      where.push('((m.sender_user_id = ? AND m.recipient_user_id = ?) OR (m.sender_user_id = ? AND m.recipient_user_id = ?))');
      params.push(req.user.id, colleagueId, colleagueId, req.user.id);
    }

    const readStatus = typeof req.query.read_status === 'string' ? req.query.read_status.trim() : '';
    if (readStatus === 'read') {
      where.push('m.is_read = 1');
    } else if (readStatus === 'unread') {
      where.push('m.is_read = 0');
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      where.push('(LOWER(m.body) LIKE LOWER(?) OR LOWER(u.full_name) LIKE LOWER(?))');
      const likeTerm = `%${search}%`;
      params.push(likeTerm, likeTerm);
    }

    const messages = await query(
      `SELECT m.*, u.full_name AS sender_name, u.avatar_url AS sender_avatar,
              r.full_name AS recipient_name, b.name AS branch_name
       FROM messages m
       JOIN users u ON u.id = m.sender_user_id
       LEFT JOIN users r ON r.id = m.recipient_user_id
       LEFT JOIN branches b ON b.id = m.branch_id
       WHERE ${where.join(' AND ')}
       ORDER BY m.id DESC LIMIT 200`,
      params
    );
    res.json({
      messages: messages.reverse().map((m) => ({
        ...m,
        is_read: Boolean(m.is_read),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/messages', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const { body: msgBody, channel_type = 'general', recipient_user_id = null } = req.body;
    if (!msgBody?.trim()) return res.status(400).json({ error: 'Message text required' });
    const recipientId = recipient_user_id ? Number(recipient_user_id) : null;
    if (recipientId) {
      const targetMember = await queryOne(
        `SELECT id FROM business_members WHERE business_id = ? AND user_id = ? AND status = 'active'`,
        [req.businessId, recipientId]
      );
      if (!targetMember) {
        return res.status(404).json({ error: 'Recipient colleague was not found in this business.' });
      }
    }
    const resolvedChannel = recipientId ? 'direct' : (channel_type === 'direct' ? 'general' : channel_type);
    const r = await execute(
      `INSERT INTO messages (business_id, branch_id, sender_user_id, recipient_user_id, channel_type, body, is_read, read_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, NULL)`,
      [req.businessId, req.branchId, req.user.id, recipientId, resolvedChannel, msgBody.trim()]
    );
    const created = await queryOne(
      `SELECT m.*, u.full_name AS sender_name, u.avatar_url AS sender_avatar,
              rc.full_name AS recipient_name, b.name AS branch_name
       FROM messages m
       JOIN users u ON u.id = m.sender_user_id
       LEFT JOIN users rc ON rc.id = m.recipient_user_id
       LEFT JOIN branches b ON b.id = m.branch_id
       WHERE m.id = ?`,
      [r.insertId]
    );
    const payload = { ...created, is_read: false };
    emitToBusiness(req.businessId, 'message:new', payload);
    res.status(201).json({ message: payload });
  } catch (err) {
    next(err);
  }
});

router.patch('/messages/read', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const unread = await query(
      `SELECT id FROM messages
       WHERE business_id = ?
         AND sender_user_id != ?
         AND is_read = 0
         AND (recipient_user_id IS NULL OR recipient_user_id = ?)`,
      [req.businessId, req.user.id, req.user.id]
    );
    if (unread.length === 0) {
      return res.json({ updatedCount: 0, messageIds: [], readAt: null });
    }
    const readAt = new Date().toISOString();
    const messageIds = unread.map((m) => m.id);
    const placeholders = messageIds.map(() => '?').join(',');
    await execute(
      `UPDATE messages SET is_read = 1, read_at = ? WHERE id IN (${placeholders}) AND business_id = ?`,
      [readAt, ...messageIds, req.businessId]
    );
    emitToBusiness(req.businessId, 'message:read', {
      businessId: req.businessId,
      readerUserId: req.user.id,
      readerName: req.user.full_name || null,
      messageIds,
      readAt,
    });
    res.json({
      updatedCount: messageIds.length,
      messageIds,
      readAt,
      readerName: req.user.full_name || null,
    });
  } catch (err) {
    next(err);
  }
});

// ================= NOTIFICATIONS =================
router.get('/notifications', authenticate, requireProfileImage, async (req, res, next) => {
  try {
    const notifications = await query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50',
      [req.user.id]
    );
    const prefs = await queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [req.user.id]);
    res.json({ notifications, preferences: prefs });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/read-all', authenticate, requireProfileImage, async (req, res, next) => {
  try {
    await execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    res.json({ message: 'All notifications marked read' });
  } catch (err) {
    next(err);
  }
});

router.put('/notifications/preferences', authenticate, requireProfileImage, async (req, res, next) => {
  try {
    const {
      in_app_enabled = 1,
      email_enabled = 1,
      low_stock_alerts = 1,
      order_alerts = 1,
      expense_alerts = 1,
      payroll_alerts = 1,
    } = req.body;
    await execute(
      `UPDATE notification_preferences SET
         in_app_enabled = ?, email_enabled = ?, sms_enabled = 0,
         low_stock_alerts = ?, order_alerts = ?, expense_alerts = ?, payroll_alerts = ?
       WHERE user_id = ?`,
      [
        in_app_enabled ? 1 : 0,
        email_enabled ? 1 : 0,
        low_stock_alerts ? 1 : 0,
        order_alerts ? 1 : 0,
        expense_alerts ? 1 : 0,
        payroll_alerts ? 1 : 0,
        req.user.id,
      ]
    );
    res.json({ message: 'Notification preferences saved' });
  } catch (err) {
    next(err);
  }
});

// ================= DASHBOARD, REPORTS & AUDIT =================
router.get('/reports/dashboard', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const branchFilter = !req.membership.all_branches_access && req.branchId ? ' AND branch_id = ?' : req.query.branch_id ? ' AND branch_id = ?' : '';
    const filterBranchId = !req.membership.all_branches_access && req.branchId ? req.branchId : req.query.branch_id ? Number(req.query.branch_id) : null;
    const baseParams = filterBranchId ? [req.businessId, filterBranchId] : [req.businessId];
    const canViewFinance = ['business_owner', 'business_admin'].includes(req.membership.role_code) || req.permissions.includes('finance.view');
    const canViewPayroll = ['business_owner', 'business_admin'].includes(req.membership.role_code) || req.permissions.includes('payroll.view');
    const requestedMonths = Number(req.query.months) === 6 ? 6 : 12;

    const bypassCache = req.query.fresh === '1';
    const dashCacheKey = `dashboard:${req.businessId}:${filterBranchId || 'all'}:${canViewFinance ? 1 : 0}:${canViewPayroll ? 1 : 0}:m${requestedMonths}`;
    const cachedDash = bypassCache ? null : getCached(dashCacheKey);
    if (cachedDash) {
      return res.json(cachedDash);
    }

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const todayStart = `${todayIso} 00:00:00`;
    const monthStart = `${todayIso.slice(0, 7)}-01 00:00:00`;
    const yearStart = `${todayIso.slice(0, 4)}-01-01 00:00:00`;
    const twoWeeksAgo = new Date(now.getTime() - 14 * 86400 * 1000).toISOString().slice(0, 10) + ' 00:00:00';

    // Build continuous calendar month sequence ending current UTC month
    const monthSlots = [];
    for (let i = requestedMonths - 1; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const shortMonth = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      const shortYear = String(d.getUTCFullYear()).slice(-2);
      const fullLabel = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      monthSlots.push({
        month: key,
        label: `${shortMonth} '${shortYear}`,
        full_label: fullLabel,
        revenue: 0,
        expenses: 0,
        cogs: 0,
        sales_count: 0,
      });
    }
    const windowStartIso = `${monthSlots[0].month}-01 00:00:00`;

    const consolidatedSalesParams = filterBranchId
      ? [todayStart, todayStart, monthStart, req.businessId, yearStart, filterBranchId]
      : [todayStart, todayStart, monthStart, req.businessId, yearStart];
    const monthlyWindowParams = filterBranchId ? [req.businessId, windowStartIso, filterBranchId] : [req.businessId, windowStartIso];

    const [
      salesAgg,
      exp,
      cogs,
      invStats,
      pendingOrders,
      custStats,
      supStats,
      dailyChart,
      monthlySalesRows,
      monthlyCogsRows,
      monthlyExpenseRows,
      topProducts,
      salesByCategory,
      salesByBranch,
      recentActivities,
      payrollCfgAgg,
      payrollTxAgg,
      payrollAcct,
      branchOverview,
    ] = await Promise.all([
      queryOne(
        `SELECT
           COALESCE(SUM(total_amount), 0) AS year_total,
           COUNT(*) AS year_count,
           COALESCE(SUM(CASE WHEN created_at >= ? THEN total_amount ELSE 0 END), 0) AS today_total,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today_count,
           COALESCE(SUM(CASE WHEN created_at >= ? THEN total_amount ELSE 0 END), 0) AS month_total
         FROM sales
         WHERE business_id = ? AND sale_status NOT IN ('cancelled', 'refunded') AND created_at >= ?${branchFilter}`,
        consolidatedSalesParams
      ),
      queryOne(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE business_id = ? AND approval_status = 'approved'${branchFilter}`,
        baseParams
      ),
      queryOne(
        `SELECT COALESCE(SUM(si.quantity * si.unit_cost), 0) AS total
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded')${filterBranchId ? ' AND s.branch_id = ?' : ''}`,
        baseParams
      ),
      queryOne(
        `SELECT COUNT(DISTINCT p.id) AS total_products,
                SUM(CASE WHEN COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= p.min_stock THEN 1 ELSE 0 END) AS low_stock,
                SUM(CASE WHEN COALESCE(i.quantity, 0) <= 0 THEN 1 ELSE 0 END) AS out_of_stock
         FROM products p
         LEFT JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
         WHERE p.business_id = ? AND p.status = 'active'`,
        [filterBranchId || req.branchId || 0, req.businessId]
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt FROM orders WHERE business_id = ? AND order_status IN ('pending', 'confirmed', 'processing')`,
        [req.businessId]
      ),
      queryOne(
        `SELECT COUNT(*) AS total_customers, COALESCE(SUM(outstanding_balance), 0) AS customer_balances FROM customers WHERE business_id = ?`,
        [req.businessId]
      ),
      queryOne(
        `SELECT COALESCE(SUM(outstanding_balance), 0) AS supplier_balances FROM suppliers WHERE business_id = ?`,
        [req.businessId]
      ),
      query(
        `SELECT SUBSTR(created_at, 1, 10) AS day, COALESCE(SUM(total_amount), 0) AS revenue, COUNT(*) AS transactions
         FROM sales WHERE business_id = ? AND sale_status NOT IN ('cancelled', 'refunded') AND created_at >= ?${branchFilter}
         GROUP BY SUBSTR(created_at, 1, 10) ORDER BY day DESC LIMIT 14`,
        filterBranchId ? [req.businessId, twoWeeksAgo, filterBranchId] : [req.businessId, twoWeeksAgo]
      ),
      query(
        `SELECT total_amount, created_at
         FROM sales
         WHERE business_id = ? AND sale_status NOT IN ('cancelled', 'refunded') AND created_at >= ?${branchFilter}`,
        monthlyWindowParams
      ),
      canViewFinance
        ? query(
            `SELECT s.created_at, (si.quantity * si.unit_cost) AS item_cost
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded') AND s.created_at >= ?${filterBranchId ? ' AND s.branch_id = ?' : ''}`,
            monthlyWindowParams
          )
        : Promise.resolve([]),
      canViewFinance
        ? query(
            `SELECT amount, COALESCE(expense_date, created_at) AS exp_date, created_at
             FROM expenses
             WHERE business_id = ? AND approval_status = 'approved' AND COALESCE(expense_date, created_at) >= ?${branchFilter}`,
            monthlyWindowParams
          )
        : Promise.resolve([]),
      query(
        `SELECT si.product_name, SUM(si.quantity) AS qty, SUM(si.line_total) AS revenue
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded')
         GROUP BY si.product_id, si.product_name ORDER BY revenue DESC LIMIT 6`,
        [req.businessId]
      ),
      query(
        `SELECT COALESCE(c.name, 'Uncategorized') AS category, SUM(si.line_total) AS revenue
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         JOIN products p ON p.id = si.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded')
         GROUP BY c.name ORDER BY revenue DESC`,
        [req.businessId]
      ),
      query(
        `SELECT b.name AS branch_name, COALESCE(SUM(s.total_amount), 0) AS revenue
         FROM branches b
         LEFT JOIN sales s ON s.branch_id = b.id AND s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded')
         WHERE b.business_id = ?
         GROUP BY b.id, b.name ORDER BY revenue DESC`,
        [req.businessId, req.businessId]
      ),
      query(
        `SELECT al.*, u.full_name AS user_name, u.avatar_url AS user_avatar
         FROM activity_logs al LEFT JOIN users u ON u.id = al.user_id
         WHERE al.business_id = ? ORDER BY al.id DESC LIMIT 50`,
        [req.businessId]
      ),
      canViewPayroll
        ? queryOne(
            `SELECT
               COUNT(*) AS configured_employees,
               SUM(CASE WHEN payroll_status = 'active' THEN 1 ELSE 0 END) AS active_employees,
               SUM(CASE WHEN payroll_status = 'active' AND next_payment_date <= ? THEN 1 ELSE 0 END) AS due_count,
               COALESCE(SUM(CASE WHEN payroll_status = 'active' AND next_payment_date <= ? THEN salary_amount ELSE 0 END), 0) AS due_amount
             FROM employee_payroll_configs WHERE business_id = ?`,
            [todayIso, todayIso, req.businessId]
          )
        : Promise.resolve(null),
      canViewPayroll
        ? queryOne(
            `SELECT
               SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END) AS pending_count,
               SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count
             FROM payroll_transactions WHERE business_id = ?`,
            [req.businessId]
          )
        : Promise.resolve(null),
      canViewPayroll
        ? queryOne(`SELECT COALESCE(available_balance, 0) AS available_balance FROM business_payroll_accounts WHERE business_id = ?`, [req.businessId])
        : Promise.resolve(null),
      getBranchOverviewMetrics(req.businessId, {
        filterBranchId: req.query.branch_id ? Number(req.query.branch_id) : null,
        viewerBranchId: req.branchId,
        allBranchesAccess: Boolean(req.membership?.all_branches_access),
      }),
    ]);

    const toMonthKey = (val) => {
      if (!val) return '';
      if (val instanceof Date) return val.toISOString().slice(0, 7);
      const s = String(val).trim();
      return s.length >= 7 ? s.slice(0, 7) : '';
    };

    const monthMap = new Map(monthSlots.map((slot) => [slot.month, slot]));
    for (const row of monthlySalesRows || []) {
      const key = toMonthKey(row.created_at);
      const slot = monthMap.get(key);
      if (slot) {
        slot.revenue += Number(row.total_amount || 0);
        slot.sales_count += 1;
      }
    }
    for (const row of monthlyCogsRows || []) {
      const key = toMonthKey(row.created_at);
      const slot = monthMap.get(key);
      if (slot) {
        slot.cogs += Number(row.item_cost || 0);
      }
    }
    for (const row of monthlyExpenseRows || []) {
      const key = toMonthKey(row.exp_date || row.created_at);
      const slot = monthMap.get(key);
      if (slot) {
        slot.expenses += Number(row.amount || 0);
      }
    }

    const monthlyTrends = monthSlots.map((slot) => {
      const revenue = roundMoney(slot.revenue);
      const expenses = canViewFinance ? roundMoney(slot.expenses) : null;
      const profit = canViewFinance ? roundMoney(slot.revenue - slot.cogs - slot.expenses) : null;
      const salesCount = Number(slot.sales_count || 0);
      const avgOrderValue = salesCount > 0 ? roundMoney(revenue / salesCount) : 0;
      return {
        month: slot.month,
        label: slot.label,
        full_label: slot.full_label,
        revenue,
        expenses,
        profit,
        sales_count: salesCount,
        avg_order_value: avgOrderValue,
      };
    });

    const currentMonthSlot = monthlyTrends[monthlyTrends.length - 1] || null;
    const prevMonthSlot = monthlyTrends.length >= 2 ? monthlyTrends[monthlyTrends.length - 2] : null;
    const prevMonthRev = Number(prevMonthSlot?.revenue || 0);
    const currMonthRev = Number(currentMonthSlot?.revenue || 0);
    const revenueMomPct =
      prevMonthRev > 0
        ? Math.round(((currMonthRev - prevMonthRev) / prevMonthRev) * 1000) / 10
        : currMonthRev > 0
          ? null
          : 0;
    const windowTotalRev = monthlyTrends.reduce((acc, m) => acc + Number(m.revenue || 0), 0);
    const windowTotalOrders = monthlyTrends.reduce((acc, m) => acc + Number(m.sales_count || 0), 0);
    const monthlyAvgRevenue = monthlyTrends.length > 0 ? roundMoney(windowTotalRev / monthlyTrends.length) : 0;
    const windowAvgOrderValue = windowTotalOrders > 0 ? roundMoney(windowTotalRev / windowTotalOrders) : 0;
    const bestMonthRaw = monthlyTrends.reduce(
      (best, m) => (Number(m.revenue || 0) > Number(best?.revenue || 0) ? m : best),
      null
    );
    const bestMonth = bestMonthRaw && bestMonthRaw.revenue > 0
      ? {
          month: bestMonthRaw.month,
          label: bestMonthRaw.full_label,
          revenue: bestMonthRaw.revenue,
          sales_count: bestMonthRaw.sales_count,
        }
      : null;

    const payrollSummary = canViewPayroll
      ? {
          active_employees: Number(payrollCfgAgg?.active_employees || 0),
          configured_employees: Number(payrollCfgAgg?.configured_employees || 0),
          due_count: Number(payrollCfgAgg?.due_count || 0),
          due_amount: Number(payrollCfgAgg?.due_amount || 0),
          pending_count: Number(payrollTxAgg?.pending_count || 0),
          paid_count: Number(payrollTxAgg?.paid_count || 0),
          available_balance: Number(payrollAcct?.available_balance || 0),
        }
      : null;

    const yearTotal = Number(salesAgg?.year_total || 0);
    const grossProfit = roundMoney(yearTotal - Number(cogs.total));
    const netProfit = roundMoney(grossProfit - Number(exp.total));

    const payload = {
      kpis: {
        sales_today: roundMoney(salesAgg?.today_total || 0),
        sales_today_count: Number(salesAgg?.today_count || 0),
        sales_month: roundMoney(salesAgg?.month_total || 0),
        sales_month_prev: roundMoney(prevMonthRev),
        revenue_mom_pct: revenueMomPct,
        monthly_avg_revenue: monthlyAvgRevenue,
        monthly_total_revenue: roundMoney(windowTotalRev),
        monthly_total_orders: windowTotalOrders,
        avg_order_value: windowAvgOrderValue,
        best_month: bestMonth,
        sales_year: roundMoney(yearTotal),
        total_expenses: canViewFinance ? roundMoney(exp.total) : null,
        gross_profit: canViewFinance ? grossProfit : null,
        net_operating_profit: canViewFinance ? netProfit : null,
        total_products: Number(invStats?.total_products || 0),
        low_stock_products: Number(invStats?.low_stock || 0),
        out_of_stock_products: Number(invStats?.out_of_stock || 0),
        pending_orders: Number(pendingOrders?.cnt || 0),
        total_customers: Number(custStats?.total_customers || 0),
        outstanding_customer_balances: canViewFinance ? roundMoney(custStats?.customer_balances || 0) : null,
        supplier_balances: canViewFinance ? roundMoney(supStats?.supplier_balances || 0) : null,
        payroll: canViewPayroll
          ? {
              active_employees: Number(payrollSummary?.active_employees || 0),
              configured_employees: Number(payrollSummary?.configured_employees || 0),
              due_count: Number(payrollSummary?.due_count || 0),
              due_amount: roundMoney(payrollSummary?.due_amount || 0),
              pending_count: Number(payrollSummary?.pending_count || 0),
              paid_count: Number(payrollSummary?.paid_count || 0),
              available_balance: roundMoney(payrollSummary?.available_balance || 0),
            }
          : null,
      },
      charts: {
        daily_sales: dailyChart.reverse(),
        monthly_trends: monthlyTrends,
        top_products: topProducts,
        sales_by_category: salesByCategory,
        sales_by_branch: salesByBranch,
      },
      branch_overview: branchOverview,
      recentActivities,
    };

    setCached(dashCacheKey, payload, 10_000);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get('/reports/analytics', authenticate, requireBusiness, requirePermission('reports.view'), async (req, res, next) => {
  try {
    const salesByEmployee = await query(
      `SELECT u.full_name AS employee_name, COUNT(s.id) AS sales_count, COALESCE(SUM(s.total_amount), 0) AS revenue
       FROM sales s JOIN users u ON u.id = s.cashier_user_id
       WHERE s.business_id = ? AND s.sale_status NOT IN ('cancelled', 'refunded')
       GROUP BY s.cashier_user_id, u.full_name ORDER BY revenue DESC`,
      [req.businessId]
    );
    const paymentBreakdown = await query(
      `SELECT payment_method, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0) AS total
       FROM payments WHERE business_id = ? GROUP BY payment_method ORDER BY total DESC`,
      [req.businessId]
    );
    const topCustomers = await query(
      `SELECT c.full_name, c.phone, c.loyalty_points, c.outstanding_balance, COUNT(s.id) AS orders_count, COALESCE(SUM(s.total_amount), 0) AS total_spent
       FROM customers c LEFT JOIN sales s ON s.customer_id = c.id AND s.sale_status NOT IN ('cancelled', 'refunded')
       WHERE c.business_id = ? GROUP BY c.id ORDER BY total_spent DESC LIMIT 10`,
      [req.businessId]
    );
    res.json({ salesByEmployee, paymentBreakdown, topCustomers });
  } catch (err) {
    next(err);
  }
});

router.post('/reports/export-job', authenticate, requireBusiness, requirePermission('reports.view'), async (req, res, next) => {
  try {
    const job = await createBackgroundJob({
      businessId: req.businessId,
      userId: req.user.id,
      jobType: 'report_export',
      stageLabel: 'queued',
    });

    const businessId = req.businessId;
    const branchId = req.branchId || 0;
    const businessName = req.business?.name || 'Business';
    const currencyCode = req.business?.currency_code || 'RWF';

    setImmediate(async () => {
      try {
        await updateBackgroundJob(job.id, { status: 'processing', progress: 25, stageLabel: 'collecting_sales' });
        const [salesRows, expenseRows, inventoryRows] = await Promise.all([
          query(
            `SELECT s.reference_number, s.total_amount, s.amount_paid, s.payment_status, s.sale_status, s.created_at,
                    b.name AS branch_name, u.full_name AS cashier_name
             FROM sales s
             LEFT JOIN branches b ON b.id = s.branch_id
             LEFT JOIN users u ON u.id = s.cashier_user_id
             WHERE s.business_id = ?
             ORDER BY s.id DESC LIMIT 2000`,
            [businessId]
          ),
          query(
            `SELECT title, category_name, amount, payment_method, approval_status, expense_date
             FROM expenses
             WHERE business_id = ?
             ORDER BY id DESC LIMIT 2000`,
            [businessId]
          ),
          query(
            `SELECT p.name, p.sku, p.purchase_price, p.selling_price, p.min_stock, COALESCE(i.quantity, 0) AS quantity
             FROM products p
             LEFT JOIN inventory i ON i.product_id = p.id AND i.branch_id = ?
             WHERE p.business_id = ? AND p.status != 'archived'
             ORDER BY p.name ASC`,
            [branchId, businessId]
          ),
        ]);

        await updateBackgroundJob(job.id, { status: 'processing', progress: 75, stageLabel: 'compiling_csv' });
        const lines = [
          `"BizTrade Africa Executive Report","${businessName.replace(/"/g, '""')}","${currencyCode}","${new Date().toISOString()}"`,
          '',
          '"SALES SUMMARY"',
          'Reference,Date,Branch,Cashier,TotalAmount,AmountPaid,PaymentStatus,SaleStatus',
          ...salesRows.map((s) =>
            [s.reference_number, s.created_at, s.branch_name || '', s.cashier_name || '', s.total_amount, s.amount_paid, s.payment_status, s.sale_status]
              .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
              .join(',')
          ),
          '',
          '"EXPENSES"',
          'Title,Category,Amount,PaymentMethod,ApprovalStatus,Date',
          ...expenseRows.map((e) =>
            [e.title, e.category_name, e.amount, e.payment_method, e.approval_status, e.expense_date]
              .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
              .join(',')
          ),
          '',
          '"INVENTORY VALUATION"',
          'Product,SKU,PurchasePrice,SellingPrice,MinStock,Quantity',
          ...inventoryRows.map((p) =>
            [p.name, p.sku, p.purchase_price, p.selling_price, p.min_stock, p.quantity]
              .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
              .join(',')
          ),
        ];
        const csvContent = lines.join('\n');

        await updateBackgroundJob(job.id, {
          status: 'completed',
          progress: 100,
          stageLabel: 'completed',
          result: {
            filename: `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report-${new Date().toISOString().slice(0, 10)}.csv`,
            salesCount: salesRows.length,
            expensesCount: expenseRows.length,
            productsCount: inventoryRows.length,
            csvContent,
          },
        });
      } catch (err) {
        await updateBackgroundJob(job.id, {
          status: 'failed',
          stageLabel: 'failed',
          errorMessage: err.message || 'Report generation failed',
        });
      }
    });

    res.status(202).json({ jobId: job.id, job });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/audit-logs', authenticate, requireBusiness, requirePermission('settings.manage'), async (req, res, next) => {
  try {
    let logs = await query(
      `SELECT bal.*, u.full_name AS user_name
       FROM business_activity_logs bal LEFT JOIN users u ON u.id = bal.user_id
       WHERE bal.business_id = ? ORDER BY bal.id DESC LIMIT 100`,
      [req.businessId]
    );
    if (!logs.length) {
      logs = await query(
        `SELECT al.*, u.full_name AS user_name
         FROM activity_logs al LEFT JOIN users u ON u.id = al.user_id
         WHERE al.business_id = ? ORDER BY al.id DESC LIMIT 100`,
        [req.businessId]
      );
    }
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// ================= AI BUSINESS ASSISTANT & GEMINI CHATBOT =================
router.post(
  '/ai/ask',
  authenticate,
  requireBusinessOrPlatformAdmin,
  requirePermission('ai.use'),
  [body('prompt').trim().notEmpty().withMessage('Please enter a business question')],
  validateRequest,
  async (req, res, next) => {
    try {
      const result = await queryBusinessAssistant({
        businessId: req.businessId,
        branchId: req.branchId,
        allBranchesAccess: Boolean(req.membership?.all_branches_access),
        userPrompt: req.body.prompt,
        businessName: req.business?.name || 'BizTrade Africa (PSACC Platform)',
        currencyCode: req.business?.currency_code || 'RWF',
        useSearch: Boolean(req.body.useSearch),
      });
      await logAudit({
        businessId: req.businessId,
        userId: req.user.id,
        action: 'ai.queried',
        entityType: 'ai_assistant',
        changes: { prompt: req.body.prompt.slice(0, 120), useSearch: Boolean(req.body.useSearch) },
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/ai/chat',
  authenticate,
  requireBusinessOrPlatformAdmin,
  requirePermission('ai.use'),
  [
    body('message').trim().notEmpty().withMessage('Please enter a message'),
    body('model').optional().isString(),
    body('rolePreset').optional().isString(),
    body('customSystemInstruction').optional().isString(),
    body('history').optional().isArray(),
    body('useSearch').optional().isBoolean(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const result = await chatWithBusinessAssistant({
        businessId: req.businessId,
        branchId: req.branchId,
        allBranchesAccess: Boolean(req.membership?.all_branches_access),
        businessName: req.business?.name || 'BizTrade Africa (PSACC Platform)',
        currencyCode: req.business?.currency_code || 'RWF',
        message: req.body.message,
        history: req.body.history,
        rolePreset: req.body.rolePreset || 'business_advisor',
        customSystemInstruction: req.body.customSystemInstruction || '',
        model: req.body.model || 'gemini-4-hydrogen',
        useSearch: Boolean(req.body.useSearch),
      });
      await logAudit({
        businessId: req.businessId,
        userId: req.user.id,
        action: 'ai.chat_turn',
        entityType: 'ai_assistant',
        changes: {
          model: result.model,
          rolePreset: result.rolePreset,
          useSearch: result.searchGrounded,
          message: req.body.message.slice(0, 120),
        },
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/ai/search',
  authenticate,
  requireBusinessOrPlatformAdmin,
  requirePermission('ai.use'),
  [body('query').trim().notEmpty().withMessage('Please enter a search query')],
  validateRequest,
  async (req, res, next) => {
    try {
      const result = await searchGroundedQuery({
        queryText: req.body.query,
        businessName: req.business?.name || 'BizTrade Africa',
        country: req.business?.country || 'Rwanda',
        currencyCode: req.business?.currency_code || 'RWF',
      });
      await logAudit({
        businessId: req.businessId,
        userId: req.user.id,
        action: 'ai.web_search',
        entityType: 'ai_assistant',
        changes: { query: req.body.query.slice(0, 120) },
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// ================= SUBSCRIPTIONS & PLATFORM SUPER ADMIN =================
router.get('/subscriptions/plans', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    const plans = await getOrCompute('public:subscription-plans', 60_000, () =>
      query('SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY monthly_price_rwf ASC')
    );
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

router.get('/subscriptions/current', authenticate, requireBusiness, async (req, res, next) => {
  try {
    const sub = await queryOne(
      `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.monthly_price_rwf, p.max_employees, p.max_branches, p.max_products
       FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.business_id = ? ORDER BY s.id DESC LIMIT 1`,
      [req.businessId]
    );
    const payments = await query(
      'SELECT * FROM subscription_payments WHERE business_id = ? ORDER BY id DESC',
      [req.businessId]
    );
    res.json({ subscription: sub, payments });
  } catch (err) {
    next(err);
  }
});

router.post('/subscriptions/subscribe', authenticate, requireBusiness, requirePermission('settings.manage'), async (req, res, next) => {
  try {
    const { plan_id, billing_cycle = 'monthly', payment_method = 'mtn_momo' } = req.body;
    const plan = await queryOne('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1', [plan_id]);
    if (!plan) return res.status(404).json({ error: 'Subscription plan not found' });

    const amount = billing_cycle === 'annual' ? Number(plan.annual_price_rwf) : Number(plan.monthly_price_rwf);
    const days = billing_cycle === 'annual' ? 365 : 30;
    const subRes = await execute(
      `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, ends_at)
       VALUES (?, ?, ?, 'active', datetime('now', '+${days} days'))`,
      [req.businessId, plan.id, billing_cycle]
    );
    if (amount > 0) {
      await execute(
        `INSERT INTO subscription_payments (subscription_id, business_id, amount_rwf, payment_method, reference_number, status)
         VALUES (?, ?, ?, ?, ?, 'verified')`,
        [subRes.insertId, req.businessId, amount, payment_method, `SUB-${Date.now()}`]
      );
    }
    res.json({ message: `Subscribed to ${plan.name} (${billing_cycle})`, subscriptionId: subRes.insertId });
  } catch (err) {
    next(err);
  }
});

// Platform Super Admin endpoints (full platform governance, business registration, admin assignment, settings)
router.get('/admin/overview', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const [
      stats,
      businessesRaw,
      rawUsers,
      admins,
      plans,
      tickets,
      inquiries,
      activityLogs,
      loginAttempts,
      settingsRows,
      bizEmpCounts,
      bizBranchCounts,
      bizSalesCounts,
      userEmpCounts,
      userAdminCounts,
      userSessionCounts,
    ] = await Promise.all([
      queryOne(
        `SELECT (SELECT COUNT(*) FROM businesses WHERE status != 'deleted' AND deleted_at IS NULL) AS total_businesses,
                (SELECT COUNT(*) FROM businesses WHERE status = 'active' AND deleted_at IS NULL) AS active_businesses,
                (SELECT COUNT(*) FROM businesses WHERE status = 'suspended' AND deleted_at IS NULL) AS suspended_businesses,
                (SELECT COUNT(*) FROM businesses WHERE status = 'pending_activation' AND deleted_at IS NULL) AS pending_activation_businesses,
                (SELECT COUNT(*) FROM businesses WHERE status = 'deleted' OR deleted_at IS NOT NULL) AS deleted_businesses,
                (SELECT COUNT(*) FROM users) AS total_users,
                (SELECT COUNT(*) FROM users WHERE is_active = 1) AS active_users,
                (SELECT COUNT(*) FROM users u WHERE u.is_platform_admin = 0 AND NOT EXISTS (SELECT 1 FROM business_members bm WHERE bm.user_id = u.id AND bm.status = 'active')) AS customer_count,
                (SELECT COUNT(*) FROM user_sessions WHERE is_revoked = 0) AS active_sessions,
                (SELECT COUNT(*) FROM support_tickets WHERE status != 'resolved') AS open_tickets,
                (SELECT COUNT(*) FROM activity_logs) AS total_audit_events,
                (SELECT COUNT(*) FROM sales WHERE sale_status NOT IN ('cancelled', 'refunded')) AS total_sales_count,
                (SELECT COALESCE(SUM(amount_rwf), 0) FROM subscription_payments WHERE status = 'verified') AS platform_subscription_revenue`
      ),
      query(
        `SELECT b.id, b.business_code, b.name, b.slug, b.category, b.logo_url, b.description,
                b.email, b.phone, b.phone_on_whatsapp, b.setup_completed, b.country, b.province, b.district, b.physical_address,
                b.currency_code, b.timezone, b.tax_enabled, b.default_tax_rate,
                b.tax_identification_number, b.operating_hours, b.is_public_listed,
                b.status, b.deleted_at, b.created_at,
                COALESCE(ba_user.id, u.id) AS primary_admin_user_id,
                COALESCE(ba_user.full_name, u.full_name) AS owner_name,
                COALESCE(ba_user.email, u.email) AS owner_email,
                COALESCE(ba_user.phone, u.phone) AS owner_phone,
                COALESCE(ba_user.avatar_url, u.avatar_url) AS owner_avatar,
                ba.status AS admin_activation_status,
                ba.activation_token AS admin_activation_token,
                ba.activated_at AS admin_activated_at,
                p.id AS plan_id, p.name AS plan_name, s.status AS subscription_status, s.billing_cycle, s.ends_at AS subscription_ends_at
         FROM businesses b
         JOIN users u ON u.id = b.owner_user_id
         LEFT JOIN business_admins ba ON ba.id = (
           SELECT id FROM business_admins WHERE business_id = b.id AND is_primary = 1 ORDER BY id DESC LIMIT 1
         )
         LEFT JOIN users ba_user ON ba_user.id = ba.user_id
         LEFT JOIN subscriptions s ON s.id = (SELECT id FROM subscriptions WHERE business_id = b.id ORDER BY id DESC LIMIT 1)
         LEFT JOIN subscription_plans p ON p.id = s.plan_id
         ORDER BY b.id DESC`
      ),
      query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.avatar_url, u.is_email_verified, u.is_active, u.is_platform_admin,
                u.last_login_at, u.created_at,
                cp.city AS customer_city, cp.country AS customer_country, cp.loyalty_tier
         FROM users u
         LEFT JOIN customer_profiles cp ON cp.user_id = u.id
         ORDER BY u.is_platform_admin DESC, u.id DESC LIMIT 300`
      ),
      query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at, u.created_at,
                COALESCE(pa.admin_level, 'super_admin') AS admin_level
         FROM users u
         LEFT JOIN platform_admins pa ON pa.user_id = u.id
         WHERE u.is_platform_admin = 1
         ORDER BY u.id DESC`
      ),
      query('SELECT * FROM subscription_plans ORDER BY monthly_price_rwf ASC'),
      query(
        `SELECT st.*, u.full_name AS user_name, u.email AS user_email, u.avatar_url AS user_avatar, b.name AS business_name
         FROM support_tickets st
         LEFT JOIN users u ON u.id = st.user_id
         LEFT JOIN businesses b ON b.id = st.business_id
         ORDER BY st.id DESC`
      ),
      query(
        `SELECT ci.*, b.name AS target_business_name
         FROM contact_inquiries ci
         LEFT JOIN businesses b ON b.id = ci.business_id
         ORDER BY ci.id DESC LIMIT 100`
      ),
      query(
        `SELECT al.*, u.full_name AS user_name, u.email AS user_email, u.avatar_url AS user_avatar, b.name AS business_name
         FROM activity_logs al
         LEFT JOIN users u ON u.id = al.user_id
         LEFT JOIN businesses b ON b.id = al.business_id
         ORDER BY al.id DESC LIMIT 200`
      ),
      query('SELECT * FROM login_attempts ORDER BY id DESC LIMIT 100'),
      query('SELECT setting_key, setting_value FROM platform_settings ORDER BY id ASC'),
      query(`SELECT business_id, COUNT(*) AS cnt FROM business_members WHERE status = 'active' GROUP BY business_id`),
      query(`SELECT business_id, COUNT(*) AS cnt FROM branches GROUP BY business_id`),
      query(`SELECT business_id, COUNT(*) AS cnt FROM sales WHERE sale_status NOT IN ('cancelled', 'refunded') GROUP BY business_id`),
      query(`SELECT bm.user_id, COUNT(*) AS cnt FROM business_members bm JOIN businesses b ON b.id = bm.business_id WHERE bm.status = 'active' AND b.deleted_at IS NULL GROUP BY bm.user_id`),
      query(`SELECT ba.user_id, COUNT(*) AS cnt FROM business_admins ba JOIN businesses b ON b.id = ba.business_id WHERE b.deleted_at IS NULL GROUP BY ba.user_id`),
      query(`SELECT user_id, COUNT(*) AS cnt FROM user_sessions WHERE is_revoked = 0 GROUP BY user_id`),
    ]);

    const bizEmpMap = new Map(bizEmpCounts.map((r) => [r.business_id, Number(r.cnt || 0)]));
    const bizBranchMap = new Map(bizBranchCounts.map((r) => [r.business_id, Number(r.cnt || 0)]));
    const bizSalesMap = new Map(bizSalesCounts.map((r) => [r.business_id, Number(r.cnt || 0)]));
    const businesses = businessesRaw.map((b) => ({
      ...b,
      employee_count: bizEmpMap.get(b.id) || 0,
      branch_count: bizBranchMap.get(b.id) || 0,
      sales_count: bizSalesMap.get(b.id) || 0,
    }));

    const userEmpMap = new Map(userEmpCounts.map((r) => [r.user_id, Number(r.cnt || 0)]));
    const userAdminMap = new Map(userAdminCounts.map((r) => [r.user_id, Number(r.cnt || 0)]));
    const userSessMap = new Map(userSessionCounts.map((r) => [r.user_id, Number(r.cnt || 0)]));

    const users = rawUsers.map((u) => {
      const business_count = userEmpMap.get(u.id) || 0;
      const admin_business_count = userAdminMap.get(u.id) || 0;
      const active_sessions = userSessMap.get(u.id) || 0;
      let account_category = 'customer';
      if (u.is_platform_admin) account_category = 'platform_super_admin';
      else if (admin_business_count > 0) account_category = 'business_admin';
      else if (business_count > 0) account_category = 'employee';
      return { ...u, business_count, admin_business_count, active_sessions, account_category };
    });

    const platformSettings = settingsRows.reduce((acc, row) => {
      acc[row.setting_key] = row.setting_value;
      return acc;
    }, {});

    res.json({
      stats,
      businesses,
      users,
      admins,
      plans,
      tickets,
      inquiries,
      activityLogs,
      loginAttempts,
      platformSettings,
    });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Register a new business + create/assign initial Business Admin with activation link
router.post(
  '/admin/businesses',
  authenticate,
  requirePlatformAdmin,
  imageUpload.single('logo'),
  [
    body('name').trim().isLength({ min: 2, max: 160 }).withMessage('Business name is required'),
    body('category').trim().notEmpty().withMessage('Business category is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid business email is required'),
    body('phone').trim().notEmpty().withMessage('Business phone number is required'),
    body('physical_address').trim().notEmpty().withMessage('Physical address is required'),
    body('admin_full_name').trim().isLength({ min: 2, max: 140 }).withMessage('Initial Business Admin full name is required'),
    body('admin_email').isEmail().normalizeEmail().withMessage('Initial Business Admin email is required'),
    body('admin_phone').trim().notEmpty().withMessage('Initial Business Admin phone is required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      if (req.file && (!verifyFileNonEmpty(req.file) || !verifyImageSignature(req.file.path))) {
        cleanupMulterFiles(req);
        return res.status(400).json({ error: 'Invalid or empty business logo image. Allowed: JPG, JPEG, PNG, or WEBP (max 5MB).' });
      }
      const {
        name,
        category,
        description = '',
        email,
        phone,
        country = 'Rwanda',
        province = 'Kigali City',
        district = 'Gasabo',
        physical_address,
        currency_code = 'RWF',
        timezone = 'Africa/Kigali',
        tax_enabled = 1,
        default_tax_rate = 18,
        tax_identification_number = '',
        operating_hours = 'Mon-Sat 08:00 - 20:00',
        initial_status = 'pending_activation',
        is_public_listed = 1,
        plan_id = null,
        branch_name = 'Main Headquarters',
        admin_full_name,
        admin_email,
        admin_phone,
      } = req.body;

      const allowedStatuses = ['active', 'pending_activation'];
      const bizStatus = allowedStatuses.includes(initial_status) ? initial_status : 'pending_activation';
      const logoUrl = req.file ? `/uploads/${req.file.filename}` : (req.body.logo_url || null);

      const existingAdminUser = await queryOne('SELECT id, is_platform_admin, is_email_verified FROM users WHERE email = ?', [admin_email]);
      if (existingAdminUser?.is_platform_admin) {
        cleanupMulterFiles(req);
        return res.status(400).json({ error: 'Platform Super Admin email cannot be assigned as a tenant Business Admin' });
      }

      const baseSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const slug = `${baseSlug || 'business'}-${crypto.randomBytes(2).toString('hex')}`;
      const businessCode = `BIZ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const activationToken = crypto.randomBytes(24).toString('hex');
      const activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const tempPasswordHash = await bcrypt.hash('admin@123', 10);

      const result = await transaction(async (tx) => {
        let adminUserId = existingAdminUser?.id;
        if (!adminUserId) {
          const uRes = await tx.execute(
            `INSERT INTO users (full_name, email, phone, password_hash, must_change_password, is_email_verified, is_active, is_platform_admin)
             VALUES (?, ?, ?, ?, 1, 0, 1, 0)`,
            [admin_full_name.trim(), admin_email, admin_phone.trim(), tempPasswordHash]
          );
          adminUserId = uRes.insertId;
          await tx.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [adminUserId]);
        } else if (!existingAdminUser.is_email_verified) {
          await tx.execute(
            `UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?`,
            [tempPasswordHash, adminUserId]
          );
        }

        const taxFlag = tax_enabled === false || tax_enabled === 'false' || tax_enabled === 0 || tax_enabled === '0' ? 0 : 1;
        const publicFlag = is_public_listed === false || is_public_listed === 'false' || is_public_listed === 0 || is_public_listed === '0' ? 0 : 1;

        const bizRes = await tx.execute(
          `INSERT INTO businesses (business_code, owner_user_id, name, slug, category, logo_url, description, email, phone, country, province, district, physical_address, currency_code, timezone, tax_enabled, default_tax_rate, tax_identification_number, operating_hours, is_public_listed, setup_completed, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
          [
            businessCode,
            adminUserId,
            name.trim(),
            slug,
            category.trim(),
            logoUrl,
            description,
            email,
            phone.trim(),
            country.trim(),
            province.trim(),
            district.trim(),
            physical_address.trim(),
            currency_code.trim().toUpperCase(),
            timezone,
            taxFlag,
            Number(default_tax_rate || 0),
            tax_identification_number,
            operating_hours,
            publicFlag,
            bizStatus,
          ]
        );
        const businessId = bizRes.insertId;

        await tx.execute(
          `INSERT INTO business_settings (business_id, language, receipt_header, receipt_footer, enabled_payment_methods)
           VALUES (?, 'en', ?, ?, ?)`,
          [
            businessId,
            `Thank you for choosing ${name.trim()}`,
            'Powered by BizTrade Africa',
            JSON.stringify(['cash', 'mtn_momo', 'airtel_money', 'bank_transfer', 'card']),
          ]
        );

        const branchRes = await tx.execute(
          `INSERT INTO branches (business_id, name, code, province, district, address, phone, manager_user_id, is_main)
           VALUES (?, ?, 'HQ-01', ?, ?, ?, ?, ?, 1)`,
          [businessId, branch_name.trim() || 'Main Headquarters', province, district, physical_address, phone, adminUserId]
        );

        const bizAdminRole = await tx.queryOne(`SELECT id FROM roles WHERE code = 'business_admin'`);
        await tx.execute(
          `INSERT INTO business_admins (business_id, user_id, is_primary, assigned_by_admin_id, activation_token, activation_expires_at, status)
           VALUES (?, ?, 1, ?, ?, ?, 'pending_activation')`,
          [businessId, adminUserId, req.user.id, activationToken, activationExpiresAt]
        );
        await tx.execute(
          `INSERT INTO business_members (business_id, user_id, role_id, assigned_branch_id, all_branches_access, job_title, status)
           VALUES (?, ?, ?, ?, 1, 'Business Admin', 'pending')`,
          [businessId, adminUserId, bizAdminRole.id, branchRes.insertId]
        );

        const defaultExpenseCats = ['Rent & Utilities', 'Transport & Delivery', 'Salaries & Wages', 'Supplies & Packaging'];
        for (const ec of defaultExpenseCats) {
          await tx.execute('INSERT INTO expense_categories (business_id, name) VALUES (?, ?)', [businessId, ec]);
        }

        const chosenPlan = plan_id
          ? await tx.queryOne('SELECT id FROM subscription_plans WHERE id = ?', [plan_id])
          : await tx.queryOne(`SELECT id FROM subscription_plans WHERE code = 'starter'`);
        if (chosenPlan) {
          await tx.execute(
            `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, ends_at)
             VALUES (?, ?, 'monthly', 'trialing', datetime('now', '+14 days'))`,
            [businessId, chosenPlan.id]
          );
        }

        await tx.execute(
          `INSERT INTO notifications (business_id, user_id, event_type, title, message, related_url)
           VALUES (?, ?, 'security_alert', ?, ?, '/app/settings')`,
          [
            businessId,
            adminUserId,
            'Temporary Password Must Be Changed',
            `Your initial Business Admin account for ${name.trim()} uses a temporary password that must be changed immediately after first login before accessing the dashboard.`,
          ]
        );

        return { businessId, adminUserId, branchId: branchRes.insertId };
      });

      const activationUrl = `/activate-account?token=${activationToken}`;
      const inviteMail = buildInvitationEmail({
        fullName: admin_full_name.trim(),
        businessName: name.trim(),
        roleName: 'Business Admin',
        activationPath: activationUrl,
        isBusinessAdmin: true,
      });
      const mailResult = await sendMail({
        to: admin_email,
        subject: inviteMail.subject,
        text: inviteMail.text,
        html: inviteMail.html,
      });

      await logAudit({
        businessId: result.businessId,
        branchId: result.branchId,
        userId: req.user.id,
        action: 'platform.business_registered',
        entityType: 'business',
        entityId: result.businessId,
        changes: { businessCode, admin_email, initial_status: bizStatus },
        ipAddress: req.ip,
      });

      invalidatePrefix('public:businesses:');
      const created = await queryOne('SELECT * FROM businesses WHERE id = ?', [result.businessId]);
      res.status(201).json({
        message: mailResult.delivered
          ? `Business ${created.name} (${businessCode}) registered and activation link emailed.`
          : `Business ${created.name} (${businessCode}) registered. Share the secure activation link with ${admin_email}.`,
        business: created,
        activation_url: !mailResult.delivered || process.env.NODE_ENV !== 'production' ? activationUrl : undefined,
        activation_token: !mailResult.delivered || process.env.NODE_ENV !== 'production' ? activationToken : undefined,
      });
    } catch (err) {
      cleanupMulterFiles(req);
      next(err);
    }
  }
);

// Super Admin: Edit business metadata
router.put(
  '/admin/businesses/:id',
  authenticate,
  requirePlatformAdmin,
  imageUpload.single('logo'),
  async (req, res, next) => {
    try {
      if (req.file && (!verifyFileNonEmpty(req.file) || !verifyImageSignature(req.file.path))) {
        cleanupMulterFiles(req);
        return res.status(400).json({ error: 'Invalid or empty business logo image. Allowed: JPG, JPEG, PNG, or WEBP (max 5MB).' });
      }
      const biz = await queryOne('SELECT * FROM businesses WHERE id = ?', [req.params.id]);
      if (!biz) {
        cleanupMulterFiles(req);
        return res.status(404).json({ error: 'Business not found' });
      }

      const {
        name,
        category,
        description,
        email,
        phone,
        country,
        province,
        district,
        physical_address,
        currency_code,
        tax_enabled,
        default_tax_rate,
        tax_identification_number,
        operating_hours,
        is_public_listed,
      } = req.body;

      const logoUrl = req.file ? `/uploads/${req.file.filename}` : null;
      const taxFlag = tax_enabled === undefined ? null : (tax_enabled === false || tax_enabled === 'false' || tax_enabled === 0 || tax_enabled === '0' ? 0 : 1);
      const publicFlag = is_public_listed === undefined ? null : (is_public_listed === false || is_public_listed === 'false' || is_public_listed === 0 || is_public_listed === '0' ? 0 : 1);

      await execute(
        `UPDATE businesses SET
           name = COALESCE(?, name),
           category = COALESCE(?, category),
           description = COALESCE(?, description),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           country = COALESCE(?, country),
           province = COALESCE(?, province),
           district = COALESCE(?, district),
           physical_address = COALESCE(?, physical_address),
           currency_code = COALESCE(?, currency_code),
           tax_enabled = COALESCE(?, tax_enabled),
           default_tax_rate = COALESCE(?, default_tax_rate),
           tax_identification_number = COALESCE(?, tax_identification_number),
           operating_hours = COALESCE(?, operating_hours),
           is_public_listed = COALESCE(?, is_public_listed),
           logo_url = COALESCE(?, logo_url),
           updated_at = datetime('now')
         WHERE id = ?`,
        [
          name?.trim() || null,
          category?.trim() || null,
          description !== undefined ? description : null,
          email || null,
          phone?.trim() || null,
          country?.trim() || null,
          province?.trim() || null,
          district?.trim() || null,
          physical_address?.trim() || null,
          currency_code?.trim().toUpperCase() || null,
          taxFlag,
          default_tax_rate !== undefined && default_tax_rate !== '' ? Number(default_tax_rate) : null,
          tax_identification_number !== undefined ? tax_identification_number : null,
          operating_hours !== undefined ? operating_hours : null,
          publicFlag,
          logoUrl,
          req.params.id,
        ]
      );

      await logAudit({
        businessId: Number(req.params.id),
        userId: req.user.id,
        action: 'platform.business_updated',
        entityType: 'business',
        entityId: req.params.id,
        changes: { name, category, currency_code },
        ipAddress: req.ip,
      });

      if (logoUrl && biz.logo_url && biz.logo_url !== logoUrl) {
        removeUploadedFile(biz.logo_url);
      }
      invalidatePrefix('public:businesses:');

      const updated = await queryOne('SELECT * FROM businesses WHERE id = ?', [req.params.id]);
      res.json({ message: 'Business details updated', business: updated });
    } catch (err) {
      cleanupMulterFiles(req);
      next(err);
    }
  }
);

router.patch('/admin/businesses/:id/status', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['active', 'suspended', 'deactivated', 'pending_activation'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const biz = await queryOne('SELECT id, deleted_at FROM businesses WHERE id = ?', [req.params.id]);
    if (!biz || biz.deleted_at) {
      return res.status(404).json({ error: 'Active business not found' });
    }
    await execute(`UPDATE businesses SET status = ?, updated_at = datetime('now') WHERE id = ?`, [status, req.params.id]);
    invalidatePrefix('public:businesses:');
    invalidateBusinessTenantCache(Number(req.params.id));
    await logAudit({
      businessId: Number(req.params.id),
      userId: req.user.id,
      action: `platform.business_${status}`,
      entityType: 'business',
      entityId: req.params.id,
      ipAddress: req.ip,
    });
    res.json({ message: `Business status updated to ${status}` });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Controlled Retention Policy soft-delete (preserves financial & audit records while locking workspace)
router.delete('/admin/businesses/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const biz = await queryOne('SELECT id, name, deleted_at FROM businesses WHERE id = ?', [req.params.id]);
    if (!biz) return res.status(404).json({ error: 'Business not found' });
    if (biz.deleted_at) return res.status(400).json({ error: 'Business is already archived/deleted under retention policy' });

    const reason = String(req.body?.reason || 'Archived under Super Admin controlled retention policy').trim();

    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE businesses SET status = 'deleted', is_public_listed = 0, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
        [biz.id]
      );
      await tx.execute(
        `UPDATE business_members SET status = 'deactivated' WHERE business_id = ?`,
        [biz.id]
      );
      await tx.execute(
        `UPDATE business_admins SET status = 'revoked', updated_at = datetime('now') WHERE business_id = ?`,
        [biz.id]
      );
    });
    invalidatePrefix('public:businesses:');
    invalidateBusinessTenantCache(biz.id);

    await logAudit({
      businessId: biz.id,
      userId: req.user.id,
      action: 'platform.business_deleted_retention',
      entityType: 'business',
      entityId: biz.id,
      changes: { reason },
      ipAddress: req.ip,
    });

    invalidatePrefix('public:businesses:');
    res.json({ message: `Business "${biz.name}" deactivated and scheduled under controlled retention policy.` });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Assign or replace primary Business Admin
router.post(
  '/admin/businesses/:id/assign-admin',
  authenticate,
  requirePlatformAdmin,
  [
    body('full_name').trim().isLength({ min: 2 }).withMessage('Full name required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('phone').trim().notEmpty().withMessage('Phone number required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const biz = await queryOne('SELECT * FROM businesses WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
      if (!biz) return res.status(404).json({ error: 'Business not found' });

      const { full_name, email, phone, replace_previous = true } = req.body;
      const existingUser = await queryOne('SELECT id, is_platform_admin, is_email_verified FROM users WHERE email = ?', [email]);
      if (existingUser?.is_platform_admin) {
        return res.status(400).json({ error: 'Platform Super Admin cannot be assigned as a Business Admin' });
      }

      const activationToken = crypto.randomBytes(24).toString('hex');
      const activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const tempPasswordHash = await bcrypt.hash('admin@123', 10);

      await transaction(async (tx) => {
        let adminUserId = existingUser?.id;
        if (!adminUserId) {
          const uRes = await tx.execute(
            `INSERT INTO users (full_name, email, phone, password_hash, must_change_password, is_email_verified, is_active, is_platform_admin)
             VALUES (?, ?, ?, ?, 1, 0, 1, 0)`,
            [full_name.trim(), email, phone.trim(), tempPasswordHash]
          );
          adminUserId = uRes.insertId;
          await tx.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [adminUserId]);
        } else if (!existingUser.is_email_verified) {
          await tx.execute(
            `UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?`,
            [tempPasswordHash, adminUserId]
          );
        }

        if (replace_previous) {
          const previousAdmins = await tx.query(
            `SELECT user_id FROM business_admins WHERE business_id = ? AND is_primary = 1 AND user_id != ?`,
            [biz.id, adminUserId]
          );
          await tx.execute(
            `UPDATE business_admins SET is_primary = 0, status = 'replaced', updated_at = datetime('now') WHERE business_id = ? AND user_id != ?`,
            [biz.id, adminUserId]
          );
          for (const prev of previousAdmins) {
            await tx.execute(
              `UPDATE business_members SET status = 'deactivated' WHERE business_id = ? AND user_id = ?`,
              [biz.id, prev.user_id]
            );
          }
        }

        await tx.execute('UPDATE businesses SET owner_user_id = ?, updated_at = datetime(\'now\') WHERE id = ?', [adminUserId, biz.id]);

        const existingBa = await tx.queryOne('SELECT id FROM business_admins WHERE business_id = ? AND user_id = ?', [biz.id, adminUserId]);
        if (existingBa) {
          await tx.execute(
            `UPDATE business_admins
             SET is_primary = 1, assigned_by_admin_id = ?, activation_token = ?, activation_expires_at = ?, status = 'pending_activation', updated_at = datetime('now')
             WHERE id = ?`,
            [req.user.id, activationToken, activationExpiresAt, existingBa.id]
          );
        } else {
          await tx.execute(
            `INSERT INTO business_admins (business_id, user_id, is_primary, assigned_by_admin_id, activation_token, activation_expires_at, status)
             VALUES (?, ?, 1, ?, ?, ?, 'pending_activation')`,
            [biz.id, adminUserId, req.user.id, activationToken, activationExpiresAt]
          );
        }

        const bizAdminRole = await tx.queryOne(`SELECT id FROM roles WHERE code = 'business_admin'`);
        const mainBranch = await tx.queryOne('SELECT id FROM branches WHERE business_id = ? ORDER BY is_main DESC, id ASC LIMIT 1', [biz.id]);
        const existingMember = await tx.queryOne('SELECT id FROM business_members WHERE business_id = ? AND user_id = ?', [biz.id, adminUserId]);
        if (existingMember) {
          await tx.execute(
            `UPDATE business_members SET role_id = ?, all_branches_access = 1, job_title = 'Business Admin', status = 'pending' WHERE id = ?`,
            [bizAdminRole.id, existingMember.id]
          );
        } else {
          await tx.execute(
            `INSERT INTO business_members (business_id, user_id, role_id, assigned_branch_id, all_branches_access, job_title, status)
             VALUES (?, ?, ?, ?, 1, 'Business Admin', 'pending')`,
            [biz.id, adminUserId, bizAdminRole.id, mainBranch?.id || null]
          );
        }
        await tx.execute(
          `INSERT INTO notifications (business_id, user_id, event_type, title, message, related_url)
           VALUES (?, ?, 'security_alert', ?, ?, '/app/settings')`,
          [
            biz.id,
            adminUserId,
            'Temporary Password Must Be Changed',
            `You have been assigned as Business Admin for ${biz.name}. If signing in with the temporary initial password, you must change it immediately before accessing the dashboard.`,
          ]
        );
      });

      const activationUrl = `/activate-account?token=${activationToken}`;
      const inviteMail = buildInvitationEmail({
        fullName: full_name.trim(),
        businessName: biz.name,
        roleName: 'Business Admin',
        activationPath: activationUrl,
        isBusinessAdmin: true,
      });
      const mailResult = await sendMail({
        to: email,
        subject: inviteMail.subject,
        text: inviteMail.text,
        html: inviteMail.html,
      });

      await logAudit({
        businessId: biz.id,
        userId: req.user.id,
        action: 'platform.business_admin_assigned',
        entityType: 'business',
        entityId: biz.id,
        changes: { new_admin_email: email, replace_previous },
        ipAddress: req.ip,
      });

      res.json({
        message: `Assigned ${email} as primary Business Admin for ${biz.name}.`,
        activation_url: !mailResult.delivered || process.env.NODE_ENV !== 'production' ? activationUrl : undefined,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Super Admin: Securely reset primary Business Admin's access (revokes sessions + sends password reset link)
router.post('/admin/businesses/:id/reset-admin-access', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const biz = await queryOne('SELECT id, name, owner_user_id FROM businesses WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!biz) return res.status(404).json({ error: 'Business not found' });

    const primaryAdmin = await queryOne(
      `SELECT u.id, u.full_name, u.email
       FROM users u
       LEFT JOIN business_admins ba ON ba.business_id = ? AND ba.is_primary = 1
       WHERE u.id = COALESCE(ba.user_id, ?)
       LIMIT 1`,
      [biz.id, biz.owner_user_id]
    );
    if (!primaryAdmin) return res.status(404).json({ error: 'Primary Business Admin account not found' });

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?', [primaryAdmin.id]);
    await execute('INSERT INTO password_resets (user_id, reset_token, expires_at) VALUES (?, ?, ?)', [
      primaryAdmin.id,
      token,
      expiresAt,
    ]);

    const resetMail = buildPasswordResetEmail({
      fullName: primaryAdmin.full_name,
      resetToken: token,
      expiresMinutes: 60,
    });
    const mailResult = await sendMail({
      to: primaryAdmin.email,
      subject: resetMail.subject,
      text: resetMail.text,
      html: resetMail.html,
    });

    await logAudit({
      businessId: biz.id,
      userId: req.user.id,
      action: 'platform.business_admin_access_reset',
      entityType: 'user',
      entityId: primaryAdmin.id,
      changes: { business_id: biz.id, target_email: primaryAdmin.email },
      ipAddress: req.ip,
    });

    res.json({
      message: mailResult.delivered
        ? `Revoked active sessions and sent recovery email to ${primaryAdmin.email}.`
        : `Revoked active sessions. Recovery email could not be delivered (${mailResult.error || 'SMTP unconfigured'}).`,
      emailDelivered: mailResult.delivered,
      devResetToken: !mailResult.delivered || process.env.NODE_ENV !== 'production' ? token : undefined,
    });
  } catch (err) {
    next(err);
  }
});

async function upsertPlatformSetting(key, value, userId) {
  const val = String(value ?? '');
  const existing = await queryOne('SELECT id FROM platform_settings WHERE setting_key = ?', [key]);
  if (existing) {
    await execute(
      `UPDATE platform_settings SET setting_value = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`,
      [val, userId, existing.id]
    );
  } else {
    await execute(
      `INSERT INTO platform_settings (setting_key, setting_value, updated_by_user_id) VALUES (?, ?, ?)`,
      [key, val, userId]
    );
  }
}

async function readPlatformSettingsMap() {
  const rows = await query('SELECT setting_key, setting_value FROM platform_settings ORDER BY id ASC');
  return rows.reduce((acc, row) => {
    acc[row.setting_key] = row.setting_value;
    return acc;
  }, {});
}

// Super Admin: Platform-wide settings
router.get('/admin/settings', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const settings = await readPlatformSettingsMap();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/admin/settings', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const updates = req.body || {};
    const allowedKeys = [
      'platform_name',
      'support_email',
      'support_phone',
      'support_phone_country',
      'support_phone_on_whatsapp',
      'platform_location',
      'social_facebook_url',
      'social_instagram_url',
      'social_x_url',
      'social_linkedin_url',
      'developer_name',
      'developer_role',
      'developer_bio',
      'developer_email',
      'developer_portfolio_url',
      'developer_github_url',
      'developer_linkedin_url',
      'default_currency',
      'default_tax_rate',
      'allow_customer_reviews',
      'business_retention_days',
      'require_email_verification',
      'development_mode',
      'development_banner_message',
      'feature_flags_json',
      'maintenance_mode',
      'maintenance_message',
      'allow_business_onboarding',
      'allow_customer_registration',
      'session_timeout_minutes',
      'max_upload_size_mb',
      'api_rate_limit_rpm',
      'audit_log_retention_days',
      'auto_backup_enabled',
    ];
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        let val = String(updates[key]);
        if (key === 'session_timeout_minutes') {
          const n = Math.min(10080, Math.max(15, parseInt(val, 10) || 480));
          val = String(n);
        } else if (key === 'max_upload_size_mb') {
          const n = Math.min(250, Math.max(2, parseInt(val, 10) || 25));
          val = String(n);
        } else if (key === 'api_rate_limit_rpm') {
          const n = Math.min(20000, Math.max(60, parseInt(val, 10) || 1200));
          val = String(n);
        } else if (key === 'audit_log_retention_days' || key === 'business_retention_days') {
          const n = Math.min(3650, Math.max(30, parseInt(val, 10) || 365));
          val = String(n);
        } else if (key === 'default_tax_rate') {
          const n = Math.min(100, Math.max(0, Number(val) || 0));
          val = String(n);
        } else if (key === 'support_phone_on_whatsapp') {
          val = isTruthyFlag(updates[key]) ? '1' : '0';
        } else if (key === 'support_phone_country') {
          val = String(updates[key] || 'RW').trim().toUpperCase().slice(0, 4) || 'RW';
        } else if (key === 'support_phone') {
          const trimmed = val.trim();
          if (trimmed) {
            const norm = normalizePhoneE164(trimmed, String(updates.support_phone_country || 'RW').trim().toUpperCase() || 'RW');
            val = norm.valid ? norm.e164 : trimmed;
          } else {
            val = '';
          }
        } else if (key === 'feature_flags_json') {
          try {
            const parsed = typeof updates[key] === 'string' ? JSON.parse(updates[key]) : updates[key];
            val = JSON.stringify(parsed && typeof parsed === 'object' ? parsed : {});
          } catch {
            return res.status(422).json({ error: 'Invalid feature flags configuration payload.' });
          }
        }
        await upsertPlatformSetting(key, val, req.user.id);
      }
    }

    await logAudit({
      userId: req.user.id,
      action: 'platform.settings_updated',
      entityType: 'platform_settings',
      changes: updates,
      ipAddress: req.ip,
    });

    const settings = await readPlatformSettingsMap();
    invalidateCache('public:platform-config');
    invalidateCache('system:runtime-flags');
    res.json({ message: 'Platform settings saved', settings });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Toggle Development / Feature Staging Mode
router.post('/admin/system-mode/development', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const enabled =
      req.body?.enabled === true ||
      req.body?.enabled === 'true' ||
      req.body?.enabled === '1' ||
      req.body?.enabled === 1;

    await upsertPlatformSetting('development_mode', enabled ? '1' : '0', req.user.id);

    if (req.body?.banner_message !== undefined) {
      await upsertPlatformSetting('development_banner_message', String(req.body.banner_message).trim(), req.user.id);
    }
    if (req.body?.feature_flags && typeof req.body.feature_flags === 'object') {
      await upsertPlatformSetting('feature_flags_json', JSON.stringify(req.body.feature_flags), req.user.id);
    }

    await logAudit({
      userId: req.user.id,
      action: enabled ? 'platform.development_mode_enabled' : 'platform.development_mode_disabled',
      entityType: 'platform_settings',
      changes: {
        development_mode: enabled ? '1' : '0',
        feature_flags: req.body?.feature_flags || undefined,
      },
      ipAddress: req.ip,
    });

    const settings = await readPlatformSettingsMap();
    invalidateCache('public:platform-config');
    invalidateCache('system:runtime-flags');

    res.json({
      message: enabled
        ? 'Development Mode turned ON. New features and staged changes can now be developed and tested safely.'
        : 'Development Mode turned OFF. Platform returned to standard production operation.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Run live verification checks, confirm staged features work properly, and turn OFF Development Mode
router.post('/admin/system-mode/confirm-release', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const checks = [];

    const dbRow = await queryOne('SELECT 1 AS ok');
    checks.push({
      id: 'database_connectivity',
      label: 'Primary database connectivity & query readiness',
      passed: Boolean(dbRow && Number(dbRow.ok) === 1),
    });

    const coreCounts = await queryOne(
      `SELECT
        (SELECT COUNT(*) FROM subscription_plans WHERE is_active = 1) AS active_plans,
        (SELECT COUNT(*) FROM roles) AS roles_count,
        (SELECT COUNT(*) FROM permissions) AS permissions_count,
        (SELECT COUNT(*) FROM users WHERE is_platform_admin = 1 AND is_active = 1) AS active_admins`
    );
    checks.push({
      id: 'subscription_plans',
      label: 'Active subscription plans available for Pricing & Onboarding',
      passed: Number(coreCounts?.active_plans || 0) > 0,
      detail: `${coreCounts?.active_plans || 0} active plans`,
    });
    checks.push({
      id: 'rbac_integrity',
      label: 'RBAC roles, permissions, and active Super Admin integrity',
      passed:
        Number(coreCounts?.roles_count || 0) > 0 &&
        Number(coreCounts?.permissions_count || 0) > 0 &&
        Number(coreCounts?.active_admins || 0) > 0,
      detail: `${coreCounts?.roles_count || 0} roles · ${coreCounts?.permissions_count || 0} permissions`,
    });

    let validFlags = true;
    if (req.body?.feature_flags && typeof req.body.feature_flags === 'object') {
      await upsertPlatformSetting('feature_flags_json', JSON.stringify(req.body.feature_flags), req.user.id);
    } else {
      const currentFlags = await queryOne(`SELECT setting_value FROM platform_settings WHERE setting_key = 'feature_flags_json'`);
      if (currentFlags?.setting_value) {
        try {
          JSON.parse(currentFlags.setting_value);
        } catch {
          validFlags = false;
        }
      }
    }
    checks.push({
      id: 'feature_flags_schema',
      label: 'Staged feature flags JSON schema validation',
      passed: validFlags,
    });

    const allPassed = checks.every((c) => c.passed);
    if (!allPassed) {
      return res.status(409).json({
        error: 'System verification detected an issue. Development Mode remains ON until resolved.',
        checks,
      });
    }

    const confirmedAt = new Date().toISOString();
    const confirmedBy = req.user.email || req.user.full_name || 'Super Admin';
    await upsertPlatformSetting('development_mode', '0', req.user.id);
    await upsertPlatformSetting('development_last_confirmed_at', confirmedAt, req.user.id);
    await upsertPlatformSetting('development_last_confirmed_by', confirmedBy, req.user.id);

    await logAudit({
      userId: req.user.id,
      action: 'platform.development_release_confirmed',
      entityType: 'platform_settings',
      changes: { confirmed_at: confirmedAt, confirmed_by: confirmedBy, checks },
      ipAddress: req.ip,
    });

    invalidatePrefix('');
    const settings = await readPlatformSettingsMap();

    res.json({
      message: 'All system verification checks passed. Changes confirmed and Development Mode turned OFF.',
      checks,
      confirmed_at: confirmedAt,
      confirmed_by: confirmedBy,
      settings,
    });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Flush in-memory server response cache
router.post('/admin/system-cache/flush', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    invalidatePrefix('');
    await logAudit({
      userId: req.user.id,
      action: 'platform.cache_flushed',
      entityType: 'platform_settings',
      ipAddress: req.ip,
    });
    res.json({ message: 'Server response cache flushed successfully.' });
  } catch (err) {
    next(err);
  }
});

// Super Admin: Managed Test Data Seeder (inspect, seed/reseed, configure, purge)
router.get('/admin/seeder', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const status = await getSeederStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/seeder/run', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const mode = req.body?.mode === 'reseed' ? 'reseed' : 'seed';
    const packs = req.body?.packs && typeof req.body.packs === 'object' ? req.body.packs : undefined;
    const result = await runTestSeeder({
      packs,
      mode,
      triggeredByUserId: req.user.id,
      triggeredByLabel: req.user.email || req.user.full_name || 'Super Admin',
    });
    await logAudit({
      userId: req.user.id,
      action: mode === 'reseed' ? 'platform.test_seeder_reset' : 'platform.test_seeder_run',
      entityType: 'test_seeder',
      changes: { mode, summary: result.summary },
      ipAddress: req.ip,
    });
    res.json({
      message:
        mode === 'reseed'
          ? 'Test seeder data cleanly reset and re-seeded.'
          : 'Test seeder data populated successfully.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/seeder/purge', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const removed = await purgeTestSeeder({ triggeredByUserId: req.user.id });
    const status = await getSeederStatus();
    await logAudit({
      userId: req.user.id,
      action: 'platform.test_seeder_purged',
      entityType: 'test_seeder',
      changes: removed,
      ipAddress: req.ip,
    });
    res.json({
      message: `Purged ${removed.removedBusinesses} test business(es) and ${removed.removedUsers} test account(s).`,
      removed,
      status,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/seeder/config', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const status = await updateSeederConfig({
      auto_bootstrap: req.body?.auto_bootstrap,
      packs: req.body?.packs,
      updatedByUserId: req.user.id,
    });
    await logAudit({
      userId: req.user.id,
      action: 'platform.test_seeder_config_updated',
      entityType: 'test_seeder',
      changes: { auto_bootstrap: status.auto_bootstrap, packs: status.packs },
      ipAddress: req.ip,
    });
    res.json({ message: 'Test seeder settings updated.', status });
  } catch (err) {
    next(err);
  }
});

// Super Admin ONLY: Upload or replace official platform logo
router.post(
  '/admin/platform-logo',
  authenticate,
  requirePlatformAdmin,
  platformLogoUpload.single('logo'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a PNG, JPG, JPEG, SVG, or WEBP logo file (max 5MB).' });
      }
      if (!verifyPlatformLogoFile(req.file.path, req.file.mimetype)) {
        removeUploadedFile(req.file.path);
        return res.status(400).json({
          error: 'Invalid or unsafe logo file. Allowed: valid PNG, JPG, JPEG, WEBP, or sanitized SVG.',
        });
      }

      const nextLogoUrl = `/uploads/platform/${req.file.filename}`;
      const existing = await queryOne(`SELECT id, setting_value FROM platform_settings WHERE setting_key = 'platform_logo_url'`);
      const previousUrl = existing?.setting_value || '';

      if (existing) {
        await execute(
          `UPDATE platform_settings SET setting_value = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`,
          [nextLogoUrl, req.user.id, existing.id]
        );
      } else {
        await execute(
          `INSERT INTO platform_settings (setting_key, setting_value, updated_by_user_id) VALUES ('platform_logo_url', ?, ?)`,
          [nextLogoUrl, req.user.id]
        );
      }

      if (previousUrl && previousUrl.startsWith('/uploads/platform/') && previousUrl !== nextLogoUrl) {
        removeUploadedFile(previousUrl);
      }

      await logAudit({
        userId: req.user.id,
        action: 'platform.logo_updated',
        entityType: 'platform_settings',
        changes: { platform_logo_url: nextLogoUrl },
        ipAddress: req.ip,
      });
      invalidateCache('public:platform-config');

      res.json({ message: 'Official platform logo updated.', platform_logo_url: nextLogoUrl });
    } catch (err) {
      if (req.file?.path) removeUploadedFile(req.file.path);
      next(err);
    }
  }
);

// Super Admin ONLY: Remove official platform logo
router.delete('/admin/platform-logo', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const existing = await queryOne(`SELECT id, setting_value FROM platform_settings WHERE setting_key = 'platform_logo_url'`);
    const previousUrl = existing?.setting_value || '';

    if (existing) {
      await execute(
        `UPDATE platform_settings SET setting_value = '', updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`,
        [req.user.id, existing.id]
      );
    } else {
      await execute(
        `INSERT INTO platform_settings (setting_key, setting_value, updated_by_user_id) VALUES ('platform_logo_url', '', ?)`,
        [req.user.id]
      );
    }

    if (previousUrl && previousUrl.startsWith('/uploads/platform/')) {
      removeUploadedFile(previousUrl);
    }

    await logAudit({
      userId: req.user.id,
      action: 'platform.logo_removed',
      entityType: 'platform_settings',
      ipAddress: req.ip,
    });
    invalidateCache('public:platform-config');

    res.json({ message: 'Official platform logo removed.', platform_logo_url: '' });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/businesses/:id/subscription', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const { plan_id, billing_cycle = 'monthly', status = 'active', days = 30 } = req.body;
    const plan = await queryOne('SELECT * FROM subscription_plans WHERE id = ?', [plan_id]);
    if (!plan) return res.status(404).json({ error: 'Subscription plan not found' });

    const durationDays = Math.max(1, Math.min(1095, parseInt(days || 30, 10)));
    const subRes = await execute(
      `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, ends_at)
       VALUES (?, ?, ?, ?, datetime('now', '+${durationDays} days'))`,
      [req.params.id, plan.id, billing_cycle, status]
    );
    await logAudit({
      userId: req.user.id,
      businessId: Number(req.params.id),
      action: 'platform.subscription_updated',
      entityType: 'subscription',
      entityId: subRes.insertId,
      changes: { plan: plan.name, status, billing_cycle, durationDays },
      ipAddress: req.ip,
    });
    res.json({ message: `Assigned ${plan.name} (${status}) for ${durationDays} days` });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/users/:id/status', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot deactivate your own active Super Admin account' });
    }
    const { is_active } = req.body;
    const activeVal = is_active ? 1 : 0;
    await execute('UPDATE users SET is_active = ? WHERE id = ?', [activeVal, targetId]);
    if (!activeVal) {
      await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?', [targetId]);
    }
    invalidateUserAuthCache(targetId, activeVal ? null : '');
    await logAudit({
      userId: req.user.id,
      action: activeVal ? 'platform.user_activated' : 'platform.user_deactivated',
      entityType: 'user',
      entityId: targetId,
      ipAddress: req.ip,
    });
    res.json({ message: activeVal ? 'User activated' : 'User deactivated and active sessions revoked' });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/users/:id/revoke-sessions', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?', [targetId]);
    invalidateUserAuthCache(targetId, '');
    await logAudit({
      userId: req.user.id,
      action: 'platform.sessions_revoked',
      entityType: 'user',
      entityId: targetId,
      ipAddress: req.ip,
    });
    res.json({ message: 'All user sessions revoked' });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/users/:id/verify-email', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    await execute(`UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`, [targetId]);
    invalidateUserAuthCache(targetId);
    await logAudit({
      userId: req.user.id,
      action: 'platform.user_email_verified',
      entityType: 'user',
      entityId: targetId,
      ipAddress: req.ip,
    });
    res.json({ message: 'User email marked verified' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/admin/users/:id/reset-password',
  authenticate,
  requirePlatformAdmin,
  [body('new_password').optional({ values: 'falsy' }).isLength({ min: 8 }).withMessage('Password must be at least 8 characters')],
  validateRequest,
  async (req, res, next) => {
    try {
      const targetId = Number(req.params.id);
      const target = await queryOne('SELECT id, full_name, email FROM users WHERE id = ?', [targetId]);
      if (!target) return res.status(404).json({ error: 'User not found' });

      const tempPassword = String(req.body.new_password || 'BizTrade@123').trim();
      const hash = await bcrypt.hash(tempPassword, 10);
      await execute(
        `UPDATE users SET password_hash = ?, must_change_password = 1, is_active = 1, updated_at = datetime('now') WHERE id = ?`,
        [hash, targetId]
      );
      await execute('UPDATE user_sessions SET is_revoked = 1 WHERE user_id = ?', [targetId]);
      invalidateUserAuthCache(targetId, '');
      await logAudit({
        userId: req.user.id,
        action: 'platform.user_password_reset',
        entityType: 'user',
        entityId: targetId,
        changes: { email: target.email },
        ipAddress: req.ip,
      });
      res.json({
        message: `Temporary password configured for ${target.full_name} and active sessions revoked.`,
        temporary_password: tempPassword,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/admin/plans/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const {
      monthly_price_rwf,
      annual_price_rwf,
      max_employees,
      max_branches,
      max_products,
      max_ai_requests_monthly,
      is_active,
    } = req.body;
    await execute(
      `UPDATE subscription_plans SET
         monthly_price_rwf = COALESCE(?, monthly_price_rwf),
         annual_price_rwf = COALESCE(?, annual_price_rwf),
         max_employees = COALESCE(?, max_employees),
         max_branches = COALESCE(?, max_branches),
         max_products = COALESCE(?, max_products),
         max_ai_requests_monthly = COALESCE(?, max_ai_requests_monthly),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        monthly_price_rwf !== undefined ? Number(monthly_price_rwf) : null,
        annual_price_rwf !== undefined ? Number(annual_price_rwf) : null,
        max_employees !== undefined ? Number(max_employees) : null,
        max_branches !== undefined ? Number(max_branches) : null,
        max_products !== undefined ? Number(max_products) : null,
        max_ai_requests_monthly !== undefined ? Number(max_ai_requests_monthly) : null,
        is_active !== undefined ? (is_active ? 1 : 0) : null,
        req.params.id,
      ]
    );
    await logAudit({
      userId: req.user.id,
      action: 'platform.plan_updated',
      entityType: 'subscription_plan',
      entityId: req.params.id,
      changes: req.body,
      ipAddress: req.ip,
    });
    invalidateCache('public:subscription-plans');
    res.json({ message: 'Subscription plan updated' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/admin/admins',
  authenticate,
  requirePlatformAdmin,
  [
    body('full_name').trim().isLength({ min: 2 }).withMessage('Full name required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('phone').trim().notEmpty().withMessage('Phone required'),
    body('password').optional({ values: 'falsy' }).isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { full_name, email, phone, password, admin_level = 'super_admin' } = req.body;
      let user = await queryOne('SELECT id FROM users WHERE email = ?', [email]);
      if (user) {
        if (password) {
          const hash = await bcrypt.hash(password, 10);
          await execute(
            'UPDATE users SET full_name = ?, phone = ?, password_hash = ?, is_platform_admin = 1, is_email_verified = 1, is_active = 1 WHERE id = ?',
            [full_name.trim(), phone.trim(), hash, user.id]
          );
        } else {
          await execute(
            'UPDATE users SET is_platform_admin = 1, is_email_verified = 1, is_active = 1 WHERE id = ?',
            [user.id]
          );
        }
        const pa = await queryOne('SELECT id FROM platform_admins WHERE user_id = ?', [user.id]);
        if (!pa) {
          await execute('INSERT INTO platform_admins (user_id, admin_level) VALUES (?, ?)', [user.id, admin_level]);
        }
      } else {
        if (!password) {
          return res.status(400).json({ error: 'Password (min 8 characters) is required for a new Super Admin account' });
        }
        const hash = await bcrypt.hash(password, 10);
        const ins = await execute(
          `INSERT INTO users (full_name, email, phone, password_hash, is_email_verified, is_active, is_platform_admin)
           VALUES (?, ?, ?, ?, 1, 1, 1)`,
          [full_name.trim(), email, phone.trim(), hash]
        );
        user = { id: ins.insertId };
        await execute('INSERT INTO platform_admins (user_id, admin_level) VALUES (?, ?)', [user.id, admin_level]);
        await execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [user.id]);
      }

      await logAudit({
        userId: req.user.id,
        action: 'platform.admin_granted',
        entityType: 'user',
        entityId: user.id,
        changes: { email, admin_level },
        ipAddress: req.ip,
      });
      res.status(201).json({ message: 'Super Admin credentials configured', userId: user.id });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/admin/credentials',
  authenticate,
  requirePlatformAdmin,
  [
    body('full_name').optional().trim().isLength({ min: 2 }),
    body('email').optional().isEmail().normalizeEmail(),
    body('new_password').optional({ values: 'falsy' }).isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { full_name, email, phone, current_password, new_password } = req.body;
      const current = await queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
      if (!current) return res.status(404).json({ error: 'Admin user not found' });

      if (email && email !== current.email) {
        const conflict = await queryOne('SELECT id FROM users WHERE email = ? AND id != ?', [email, req.user.id]);
        if (conflict) return res.status(409).json({ error: 'Another user already uses that email' });
      }

      let nextHash = current.password_hash;
      if (new_password) {
        if (!current_password) {
          return res.status(400).json({ error: 'Enter your current password to set a new password' });
        }
        const ok = await bcrypt.compare(current_password, current.password_hash);
        if (!ok) return res.status(400).json({ error: 'Current password is incorrect' });
        nextHash = await bcrypt.hash(new_password, 10);
      }

      await execute(
        `UPDATE users SET
           full_name = COALESCE(?, full_name),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           password_hash = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
        [full_name?.trim() || null, email || null, phone?.trim() || null, nextHash, req.user.id]
      );

      await logAudit({
        userId: req.user.id,
        action: 'platform.admin_credentials_updated',
        entityType: 'user',
        entityId: req.user.id,
        ipAddress: req.ip,
      });

      const updated = await queryOne(
        'SELECT id, full_name, email, phone, avatar_url, is_email_verified, is_platform_admin FROM users WHERE id = ?',
        [req.user.id]
      );
      res.json({ message: 'Super Admin credentials updated', user: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/support/tickets', authenticate, requireProfileImage, async (req, res, next) => {
  try {
    const { subject, message, priority = 'medium', business_id = null } = req.body;
    if (!subject?.trim() || !message?.trim()) return res.status(400).json({ error: 'Subject and message required' });
    const r = await execute(
      'INSERT INTO support_tickets (business_id, user_id, subject, message, priority) VALUES (?, ?, ?, ?, ?)',
      [business_id, req.user.id, subject.trim(), message.trim(), priority]
    );

    const supportRow = await queryOne(`SELECT setting_value FROM platform_settings WHERE setting_key = 'support_email'`);
    const recipients = Array.from(new Set(['allofme140@gmail.com', supportRow?.setting_value].filter(Boolean))).join(',');
    void sendMail({
      to: recipients,
      replyTo: req.user.email,
      subject: `[BizTrade Africa Support Ticket #${r.insertId}] ${subject.trim()}`,
      text: `New support ticket from ${req.user.full_name} (${req.user.email})\nPriority: ${priority}\n\n${message.trim()}`,
    });

    const superAdmins = await query('SELECT id FROM users WHERE is_platform_admin = 1 AND is_active = 1');
    void Promise.all(
      superAdmins.map((sa) =>
        createNotification({
          userId: sa.id,
          eventType: 'support_ticket',
          title: `New Support Ticket: ${subject.trim()}`,
          message: `${req.user.full_name} (${req.user.email}) — ${message.trim().slice(0, 120)}`,
          relatedUrl: '/app/admin',
        })
      )
    );

    res.status(201).json({ id: r.insertId, message: 'Support ticket submitted' });
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/tickets/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    const { status, admin_notes } = req.body;
    await execute(
      `UPDATE support_tickets SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes), updated_at = datetime('now') WHERE id = ?`,
      [status || null, admin_notes || null, req.params.id]
    );
    await logAudit({
      userId: req.user.id,
      action: 'platform.ticket_updated',
      entityType: 'support_ticket',
      entityId: req.params.id,
      changes: { status },
      ipAddress: req.ip,
    });
    res.json({ message: 'Ticket updated' });
  } catch (err) {
    next(err);
  }
});

router.delete('/admin/inquiries/:id', authenticate, requirePlatformAdmin, async (req, res, next) => {
  try {
    await execute('DELETE FROM contact_inquiries WHERE id = ?', [req.params.id]);
    res.json({ message: 'Inquiry deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/smtp-status', authenticate, requirePlatformAdmin, async (_req, res, next) => {
  try {
    const status = await verifySmtpConnection({ force: true });
    res.json(status);
  } catch (err) {
    next(err);
  }
});

// Public Contact Form — saves to DB, notifies Super Admins, and sends inquiry email to allofme140@gmail.com
router.post(
  '/public/contact',
  [
    body('full_name').trim().notEmpty().withMessage('Full name required'),
    body('email').isEmail().withMessage('Valid email required'),
    body('message').trim().notEmpty().withMessage('Message required'),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const { full_name, email, phone = '', business_name = '', message } = req.body;
      const cleanName = full_name.trim();
      const cleanEmail = String(email).trim().toLowerCase();
      const cleanMsg = message.trim();

      const [insRes, supportRow, superAdmins] = await Promise.all([
        execute(
          'INSERT INTO contact_inquiries (full_name, email, phone, business_name, message) VALUES (?, ?, ?, ?, ?)',
          [cleanName, cleanEmail, phone, business_name, cleanMsg]
        ),
        queryOne(`SELECT setting_value FROM platform_settings WHERE setting_key = 'support_email'`),
        query('SELECT id FROM users WHERE is_platform_admin = 1 AND is_active = 1'),
      ]);

      const recipients = Array.from(new Set(['allofme140@gmail.com', supportRow?.setting_value].filter(Boolean))).join(',');
      const emailBody = [
        `New BizTrade Africa Inquiry (#${insRes.insertId})`,
        `From: ${cleanName}`,
        `Email: ${cleanEmail}`,
        `Phone: ${phone || 'Not provided'}`,
        `Business: ${business_name || 'Not specified'}`,
        '',
        'Message:',
        cleanMsg,
      ].join('\n');

      const contactSubject = `BizTrade Africa Inquiry from ${cleanName}${business_name ? ` (${business_name})` : ''}`;
      const mailResult = await sendMail({
        to: recipients,
        replyTo: cleanEmail,
        subject: contactSubject,
        text: emailBody,
        html: buildNotificationEmail({
          title: contactSubject,
          message: emailBody,
          replyNote: `Reply directly to ${cleanEmail} to respond to this inquiry.`,
        }),
      });

      void Promise.all(
        superAdmins.map((sa) =>
          createNotification({
            userId: sa.id,
            eventType: 'contact_inquiry',
            title: `New Inquiry from ${cleanName}`,
            message: `${cleanEmail}${business_name ? ` · ${business_name}` : ''} — ${cleanMsg.slice(0, 140)}`,
            relatedUrl: '/app/admin',
          })
        )
      );

      res.status(201).json({
        id: insRes.insertId,
        routed_to: 'allofme140@gmail.com',
        email_delivered: Boolean(mailResult.delivered),
        message: mailResult.delivered
          ? 'Thank you! Your inquiry has been delivered to our support team (allofme140@gmail.com) and we will reach out shortly.'
          : 'Your inquiry has been saved to our platform support team inbox. Email forwarding is temporarily unavailable.',
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
