import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { env } from './config/env.js';
import { getDialect, query, queryOne } from './config/db.js';
import { ensureSeededOnce } from './config/rbac.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestContextMiddleware } from './middleware/requestContext.js';
import { httpCompressionMiddleware } from './middleware/compression.js';
import { getCacheStats, getOrCompute } from './services/cacheService.js';
import authRoutes from './routes/authRoutes.js';
import businessRoutes from './routes/businessRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import salesRoutes from './routes/salesRoutes.js';
import operationsRoutes from './routes/operationsRoutes.js';
import collaborationRoutes from './routes/collaborationRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import videoRoutes from './routes/videoRoutes.js';
import recruitmentRoutes from './routes/recruitmentRoutes.js';
import payrollRoutes from './routes/payrollRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import monitoringRoutes from './routes/monitoringRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import { recordMonitoringEvent } from './services/monitoringService.js';
import { recordApiMetric } from './services/metricsService.js';

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createBackendApp() {
  const app = express();

  app.set('trust proxy', 1);

  if (env.nodeEnv === 'production') {
    app.use((req, res, next) => {
      const proto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
      const host = String(req.get('host') || '');
      if (proto === 'http' && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
        return res.redirect(301, `https://${host}${req.originalUrl}`);
      }
      return next();
    });
  }

  app.use(requestContextMiddleware);
  app.use(httpCompressionMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      frameguard: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      strictTransportSecurity:
        env.nodeEnv === 'production'
          ? { maxAge: 31536000, includeSubDomains: true, preload: true }
          : false,
    })
  );

  const corsOptions =
    env.nodeEnv === 'production' && env.corsOrigins.length > 0
      ? {
          origin(origin, cb) {
            if (!origin || env.corsOrigins.includes(origin) || origin === env.appUrl) {
              return cb(null, true);
            }
            return cb(new Error('Origin not allowed by CORS policy'));
          },
          credentials: true,
        }
      : { origin: true, credentials: true };

  app.use(cors(corsOptions));
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  function resolvePublicOrigin(req) {
    const configured = String(process.env.APP_URL || '').trim();
    if (configured && !configured.includes('localhost')) {
      return configured.replace(/\/$/, '');
    }
    const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
    return `${proto}://${host}`.replace(/\/$/, '');
  }

  function toIsoDate(raw) {
    if (!raw) return '';
    if (raw instanceof Date) {
      return Number.isNaN(raw.getTime()) ? '' : raw.toISOString().slice(0, 10);
    }
    const s = String(raw).trim();
    const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(s);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
  }

  function toAbsoluteAssetUrl(origin, urlOrPath) {
    if (!urlOrPath) return '';
    const s = String(urlOrPath).trim();
    if (!s || s.startsWith('data:')) return '';
    if (s.startsWith('http://') || s.startsWith('https://')) return s;
    return `${origin}${s.startsWith('/') ? '' : '/'}${s}`;
  }

  // Search Engine Optimization: robots.txt & dynamic sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /products',
        'Allow: /businesses',
        'Allow: /jobs',
        'Allow: /features',
        'Allow: /pricing',
        'Allow: /about',
        'Allow: /contact',
        'Allow: /track-order',
        'Allow: /terms',
        'Allow: /privacy',
        'Allow: /og-share.jpg',
        'Allow: /favicon.svg',
        'Disallow: /app',
        'Disallow: /api/',
        'Disallow: /customer',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /activate-account',
        'Disallow: /forgot-password',
        'Disallow: /change-temporary-password',
        'Disallow: /complete-profile',
        'Disallow: /jobs/*/apply',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/opensearch.xml', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Content-Type', 'application/opensearchdescription+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">',
        '  <ShortName>BizTrade</ShortName>',
        '  <LongName>BizTrade Africa — Business POS, Inventory &amp; Marketplace</LongName>',
        '  <Description>Search verified businesses, products, jobs, and storefronts on BizTrade Africa.</Description>',
        '  <Tags>biztrade biztrade-africa bta pos inventory erp marketplace storefronts jobs</Tags>',
        `  <Image height="64" width="64" type="image/svg+xml">${escapeXml(`${origin}/favicon.svg`)}</Image>`,
        `  <Url type="text/html" method="get" template="${escapeXml(`${origin}/businesses?q={searchTerms}`)}" />`,
        '  <InputEncoding>UTF-8</InputEncoding>',
        '  <OutputEncoding>UTF-8</OutputEncoding>',
        '</OpenSearchDescription>',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const origin = resolvePublicOrigin(req);
      const cacheKey = `seo:sitemap:${origin}`;
      const xml = await getOrCompute(cacheKey, 60_000, async () => {
        const [businesses, jobs, featuredProducts] = await Promise.all([
          query(
            `SELECT name, slug, logo_url, updated_at FROM businesses
             WHERE status = 'active' AND is_public_listed = 1 AND deleted_at IS NULL
             ORDER BY id DESC LIMIT 500`
          ),
          query(
            `SELECT v.id, v.updated_at FROM job_vacancies v
             JOIN businesses b ON b.id = v.business_id
             WHERE v.status = 'published' AND b.status = 'active' AND b.is_public_listed = 1 AND b.deleted_at IS NULL
             ORDER BY v.id DESC LIMIT 500`
          ),
          query(
            `SELECT p.name, p.image_url FROM products p
             JOIN businesses b ON b.id = p.business_id
             WHERE p.status = 'active' AND b.status = 'active' AND b.is_public_listed = 1 AND b.deleted_at IS NULL
               AND p.image_url IS NOT NULL AND p.image_url != ''
             ORDER BY p.id DESC LIMIT 20`
          ).catch(() => []),
        ]);

        const today = new Date().toISOString().slice(0, 10);
        const productImagesXml = featuredProducts
          .map((p) => {
            const imgUrl = toAbsoluteAssetUrl(origin, p.image_url);
            if (!imgUrl) return '';
            return `<image:image><image:loc>${escapeXml(imgUrl)}</image:loc><image:title>${escapeXml(p.name)}</image:title></image:image>`;
          })
          .filter(Boolean)
          .join('');

        const staticPaths = [
          {
            loc: '/',
            changefreq: 'daily',
            priority: '1.0',
            lastmod: today,
            imagesXml: `<image:image><image:loc>${escapeXml(`${origin}/og-share.jpg`)}</image:loc><image:title>BizTrade Africa — Business POS, Inventory &amp; Commerce</image:title></image:image>`,
          },
          { loc: '/products', changefreq: 'daily', priority: '0.9', lastmod: today, imagesXml: productImagesXml },
          { loc: '/businesses', changefreq: 'daily', priority: '0.9', lastmod: today },
          { loc: '/jobs', changefreq: 'daily', priority: '0.9', lastmod: today },
          { loc: '/features', changefreq: 'weekly', priority: '0.8', lastmod: today },
          { loc: '/pricing', changefreq: 'weekly', priority: '0.8', lastmod: today },
          { loc: '/about', changefreq: 'monthly', priority: '0.7', lastmod: today },
          { loc: '/contact', changefreq: 'monthly', priority: '0.7', lastmod: today },
          { loc: '/track-order', changefreq: 'weekly', priority: '0.6', lastmod: today },
          { loc: '/privacy', changefreq: 'yearly', priority: '0.4', lastmod: today },
          { loc: '/terms', changefreq: 'yearly', priority: '0.4', lastmod: today },
        ];

        const urls = [
          ...staticPaths.map(
            (item) =>
              `  <url><loc>${escapeXml(`${origin}${item.loc}`)}</loc><lastmod>${item.lastmod}</lastmod><changefreq>${item.changefreq}</changefreq><priority>${item.priority}</priority>${item.imagesXml || ''}</url>`
          ),
          ...businesses.map((b) => {
            const iso = toIsoDate(b.updated_at);
            const lastmod = iso ? `<lastmod>${escapeXml(iso)}</lastmod>` : '';
            const logoAbs = toAbsoluteAssetUrl(origin, b.logo_url);
            const imgXml = logoAbs
              ? `<image:image><image:loc>${escapeXml(logoAbs)}</image:loc><image:title>${escapeXml(b.name)}</image:title></image:image>`
              : '';
            return `  <url><loc>${escapeXml(`${origin}/businesses/${encodeURIComponent(b.slug)}`)}</loc>${lastmod}<changefreq>daily</changefreq><priority>0.8</priority>${imgXml}</url>`;
          }),
          ...jobs.map((j) => {
            const iso = toIsoDate(j.updated_at);
            const lastmod = iso ? `<lastmod>${escapeXml(iso)}</lastmod>` : '';
            return `  <url><loc>${escapeXml(`${origin}/jobs/${j.id}`)}</loc>${lastmod}<changefreq>daily</changefreq><priority>0.7</priority></url>`;
          }),
        ];

        return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>`;
      });

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.send(xml);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate sitemap');
    }
  });

  async function getRuntimeSystemFlags() {
    try {
      return await getOrCompute('system:runtime-flags', 30_000, async () => {
        const rows = await query(
          `SELECT setting_key, setting_value FROM platform_settings
           WHERE setting_key IN ('development_mode', 'maintenance_mode', 'maintenance_message', 'api_rate_limit_rpm')`
        );
        const flags = {
          development_mode: '0',
          maintenance_mode: '0',
          maintenance_message: 'BizTrade Africa is undergoing scheduled maintenance. Please try again shortly.',
          api_rate_limit_rpm: '1200',
        };
        for (const r of rows) {
          flags[r.setting_key] = r.setting_value ?? flags[r.setting_key];
        }
        return flags;
      });
    } catch {
      return { development_mode: '0', maintenance_mode: '0', maintenance_message: '', api_rate_limit_rpm: '1200' };
    }
  }

  app.use('/api', async (req, res, next) => {
    const start = performance.now();
    if (req.path.startsWith('/auth') || req.headers.authorization || req.headers['x-business-id']) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    try {
      if (getDialect() === 'postgres' && !req.path.startsWith('/health')) {
        await ensureSeededOnce();
      }
      const flags = await getRuntimeSystemFlags();
      res.setHeader('X-Platform-Mode', flags.development_mode === '1' ? 'development' : 'production');

      if (flags.maintenance_mode === '1') {
        const bypass =
          req.path.startsWith('/health') ||
          req.path === '/public/platform-config' ||
          req.path === '/auth/login' ||
          req.path === '/auth/firebase-google' ||
          req.path === '/auth/me' ||
          req.path === '/auth/logout' ||
          req.path.startsWith('/admin');
        if (!bypass) {
          let isSuperAdmin = false;
          const authHeader = req.headers.authorization || '';
          const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
          if (token) {
            try {
              const decoded = jwt.verify(token, env.jwtSecret);
              isSuperAdmin = Boolean(decoded?.isPlatformAdmin);
            } catch {
              isSuperAdmin = false;
            }
          }
          if (!isSuperAdmin) {
            return res.status(503).json({
              error: flags.maintenance_message || 'System is temporarily in maintenance mode. Please try again shortly.',
              code: 'MAINTENANCE_MODE',
              maintenance: true,
            });
          }
        }
      }
    } catch {
      // Do not fail normal traffic if runtime flag lookup has a transient error
    }
    res.on('finish', () => {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      recordApiMetric({
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs,
      });
      if (durationMs > 2500 && !req.path.startsWith('/ads/videos/uploads')) {
        void recordMonitoringEvent({
          severity: 'warning',
          category: 'performance',
          module: req.path,
          message: `Slow API response (${durationMs}ms) on ${req.method} ${req.originalUrl}`,
          meta: { statusCode: res.statusCode, durationMs },
        });
      }
      if (res.statusCode === 403 && req.path !== '/auth/me') {
        void recordMonitoringEvent({
          severity: 'info',
          category: 'security',
          module: req.path,
          message: `Access denied (403) on ${req.method} ${req.path}`,
          meta: { ip: req.ip },
        });
      }
    });
    next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 1200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) =>
      req.path.startsWith('/ads/videos/uploads') ||
      req.path.startsWith('/jobs/'),
  });

  app.use('/uploads', express.static(path.resolve(process.cwd(), 'backend', 'uploads'), { maxAge: '7d' }));

  app.get('/api/health/live', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'alive',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health/ready', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const started = performance.now();
    try {
      await queryOne('SELECT 1 AS ok');
      const dbLatencyMs = Math.round((performance.now() - started) * 100) / 100;
      res.json({
        status: 'ready',
        dialect: getDialect(),
        dbLatencyMs,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'not_ready',
        error: 'Database readiness check failed',
        requestId: req.requestId || undefined,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/health', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const started = performance.now();
    try {
      await queryOne('SELECT 1 AS ok');
      const dbLatencyMs = Math.round((performance.now() - started) * 100) / 100;
      const cacheStats = getCacheStats();
      res.json({
        status: 'ok',
        platform: 'BizTrade Africa',
        dialect: getDialect(),
        uptimeSeconds: Math.round(process.uptime()),
        dbLatencyMs,
        cache: {
          hitRatePct: cacheStats.hitRatePct,
          activeEntries: cacheStats.activeEntries,
        },
        requestId: req.requestId || undefined,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'error',
        error: 'Service temporarily unavailable',
        requestId: req.requestId || undefined,
      });
    }
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api', apiLimiter);
  app.use('/api', searchRoutes);
  app.use('/api', jobRoutes);
  app.use('/api', payrollRoutes);
  app.use('/api', businessRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api', salesRoutes);
  app.use('/api', operationsRoutes);
  app.use('/api', collaborationRoutes);
  app.use('/api', customerRoutes);
  app.use('/api', videoRoutes);
  app.use('/api', recruitmentRoutes);
  app.use('/api', monitoringRoutes);

  app.use('/api/*', (req, res) => {
    res.status(404).json({
      error: 'API endpoint not found',
      ...(req.requestId ? { requestId: req.requestId } : {}),
    });
  });

  app.use(errorHandler);
  return app;
}
