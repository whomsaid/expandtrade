import crypto from 'node:crypto';

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

export function sanitizeRequestId(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return SAFE_REQUEST_ID_RE.test(trimmed) ? trimmed : '';
}

export function requestContextMiddleware(req, res, next) {
  const incoming = sanitizeRequestId(req.get('x-request-id'));
  const requestId = incoming || crypto.randomUUID();
  const startedAt = performance.now();

  req.requestId = requestId;
  req.startedAt = startedAt;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const isSlow = durationMs > 3000 && !String(req.path || '').includes('/ads/videos/uploads');
    if (res.statusCode >= 500 || isSlow) {
      const level = res.statusCode >= 500 ? 'ERROR' : 'SLOW';
      console.warn(
        JSON.stringify({
          level,
          requestId,
          method: req.method,
          path: req.originalUrl || req.path,
          status: res.statusCode,
          durationMs,
          ts: new Date().toISOString(),
        })
      );
    }
  });

  next();
}
