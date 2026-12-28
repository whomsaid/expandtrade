import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './backend/config/env.js';
import { closeDatabase, getDialect, initDatabase, queryOne } from './backend/config/db.js';
import { ensureSeededOnce } from './backend/config/rbac.js';
import { createBackendApp } from './backend/app.js';
import { setPublicSocketIo, setSocketIo } from './backend/services/auditService.js';
import { startPayrollScheduler, stopPayrollScheduler } from './backend/services/payrollScheduler.js';
import { recordMonitoringEvent, startMonitoringScheduler } from './backend/services/monitoringService.js';
import { injectServerSideSeo } from './backend/services/seoService.js';

async function startServer() {
  await initDatabase();
  if (getDialect() !== 'postgres') {
    await ensureSeededOnce();
  }

  const app = createBackendApp();
  const httpServer = http.createServer(app);
  // Allow long/slow file and video uploads without an arbitrary 5-minute Node HTTP wall
  httpServer.requestTimeout = 0;
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const io = new SocketIOServer(httpServer, {
    cors: { origin: true, credentials: true },
  });

  // Authenticate Socket.IO connections & enforce strict tenant room isolation
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Unauthorized socket connection'));
      const decoded = jwt.verify(token, env.jwtSecret);
      socket.data.userId = decoded.sub;
      next();
    } catch {
      next(new Error('Invalid socket token'));
    }
  });

  const emitBusinessPresence = (bizId: number) => {
    const room = io.sockets.adapter.rooms.get(`business:${bizId}`);
    const onlineCount = room ? room.size : 0;
    io.to(`business:${bizId}`).emit('business:presence', { businessId: bizId, onlineCount });
  };

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    socket.on('realtime:ping', (ack) => {
      if (typeof ack === 'function') ack({ ok: true, serverTimeMs: Date.now() });
    });

    socket.on('business:join', async (businessId) => {
      const id = Number(businessId);
      if (!id) return;
      const userRow = await queryOne(
        `SELECT full_name, is_platform_admin FROM users WHERE id = ? AND is_active = 1`,
        [userId]
      );
      if (!userRow) return;
      const member = userRow.is_platform_admin
        ? { id: 0 }
        : await queryOne(
            `SELECT id FROM business_members WHERE business_id = ? AND user_id = ? AND status = 'active'`,
            [id, userId]
          );
      if (member) {
        const previousBusinesses: number[] = [];
        for (const room of socket.rooms) {
          if (room.startsWith('business:')) {
            socket.leave(room);
            const prevId = Number(room.replace('business:', ''));
            if (prevId && prevId !== id) previousBusinesses.push(prevId);
          }
        }
        socket.data.businessId = id;
        socket.data.userName = String(userRow.full_name || 'Colleague').slice(0, 80);
        socket.join(`business:${id}`);
        for (const prevId of previousBusinesses) {
          io.to(`business:${prevId}`).emit('message:typing', {
            businessId: prevId,
            userId,
            userName: socket.data.userName,
            recipientUserId: null,
            isTyping: false,
            at: Date.now(),
          });
          emitBusinessPresence(prevId);
        }
        emitBusinessPresence(id);
      }
    });

    socket.on('message:typing', async (payload = {}) => {
      const bizId = Number(socket.data.businessId);
      if (!bizId) return;
      const isTyping = Boolean(payload?.isTyping);
      const rawRecipient = payload?.recipientUserId ? Number(payload.recipientUserId) : null;
      const eventPayload = {
        businessId: bizId,
        userId,
        userName: socket.data.userName || 'Colleague',
        recipientUserId: rawRecipient && Number.isInteger(rawRecipient) && rawRecipient > 0 ? rawRecipient : null,
        isTyping,
        at: Date.now(),
      };
      if (eventPayload.recipientUserId) {
        const validTarget = await queryOne(
          `SELECT id FROM business_members WHERE business_id = ? AND user_id = ? AND status = 'active'`,
          [bizId, eventPayload.recipientUserId]
        );
        if (!validTarget) return;
        io.to(`user:${eventPayload.recipientUserId}`).emit('message:typing', eventPayload);
      } else {
        socket.to(`business:${bizId}`).emit('message:typing', eventPayload);
      }
    });

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room.startsWith('business:')) {
          const bizId = Number(room.replace('business:', ''));
          if (bizId) {
            socket.to(`business:${bizId}`).emit('message:typing', {
              businessId: bizId,
              userId,
              userName: socket.data.userName || 'Colleague',
              recipientUserId: null,
              isTyping: false,
              at: Date.now(),
            });
            setTimeout(() => emitBusinessPresence(bizId), 0);
          }
        }
      }
    });
  });

  // Read-only public namespace for live catalog/stock updates (no auth required, zero PII emitted)
  const publicIo = io.of('/public');
  publicIo.on('connection', (socket) => {
    socket.join('public:catalog');

    socket.on('public:business:watch', (businessId) => {
      const id = Number(businessId);
      if (!Number.isInteger(id) || id <= 0) return;
      for (const room of socket.rooms) {
        if (room.startsWith('public:business:')) socket.leave(room);
      }
      socket.join(`public:business:${id}`);
    });
  });

  setSocketIo(io);
  setPublicSocketIo(publicIo);
  startPayrollScheduler(60_000);
  startMonitoringScheduler(5 * 60 * 1000);

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true' || Boolean(process.env.CONTROL_PLANE_PORT);
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (
                  (id.includes('vite/dist/client/client.mjs') || id === '/@vite/client') &&
                  code.includes('transport.connect(createHMRHandler(handleMessage));')
                ) {
                  return code.replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: WebSocket transport suppressed */'
                  );
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ...(hmrDisabled ? { ws: false, watch: null } : {}),
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    const devIndexPath = path.resolve(process.cwd(), 'index.html');
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) return next();
      const accept = String(req.headers.accept || '');
      if (accept && !accept.includes('text/html') && !accept.includes('*/*')) return next();
      try {
        const rawTemplate = fs.readFileSync(devIndexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const renderedHtml = await injectServerSideSeo(req, transformed);
        res.setHeader('Cache-Control', 'no-cache');
        res.status(200).type('text/html; charset=utf-8').send(renderedHtml);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const distHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (/\.(webp|jpg|jpeg|png|svg|woff2|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.get('*', async (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      const renderedHtml = await injectServerSideSeo(req, distHtml);
      res.type('text/html; charset=utf-8').send(renderedHtml);
    });
  }

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`[BizTrade Africa] Server running at http://localhost:${env.port}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal = 'SIGTERM') => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => {
      console.error(`[Shutdown] Forced exit after 10s timeout (${signal})`);
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    try {
      stopPayrollScheduler();
      io.close();
      await new Promise((resolve) => {
        httpServer.close(() => resolve(undefined));
      });
      await closeDatabase();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch (err) {
      console.error('[Shutdown Error]', err);
      clearTimeout(forceTimer);
      process.exit(1);
    }
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? reason.message : String(reason);
    console.error('[Unhandled Rejection]', reason);
    void recordMonitoringEvent({
      severity: 'critical',
      category: 'runtime',
      module: 'server',
      message: `Unhandled promise rejection: ${msg.slice(0, 180)}`,
      notifySuperAdmins: false,
    }).catch(() => {});
  });

  process.on('uncaughtException', (err) => {
    console.error('[Uncaught Exception]', err);
    void recordMonitoringEvent({
      severity: 'critical',
      category: 'runtime',
      module: 'server',
      message: `Uncaught exception: ${String(err?.message || err).slice(0, 180)}`,
      notifySuperAdmins: false,
    }).catch(() => {});
    void shutdown('uncaughtException');
  });
}

startServer().catch((err) => {
  console.error('[Startup Fatal Error]', err);
  process.exit(1);
});
