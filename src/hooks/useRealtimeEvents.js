import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Subscribe to authenticated Socket.IO events on the workspace/user channel
 * with automatic burst debouncing and reconnect resync.
 */
export function useRealtimeEvents(events, handler, options = {}) {
  const { socket } = useAuth();
  const { debounceMs = 200, enabled = true, resyncOnReconnect = true } = options;
  const handlerRef = useRef(handler);
  const eventsKey = Array.isArray(events) ? events.join('|') : String(events || '');

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!enabled || !socket || !eventsKey) return undefined;
    const eventList = eventsKey.split('|').filter(Boolean);
    if (!eventList.length) return undefined;

    let timer = null;
    let lastPayload = null;
    let lastEvent = '';
    let hasConnectedOnce = Boolean(socket.connected);

    const schedule = (eventName, payload) => {
      lastEvent = eventName;
      lastPayload = payload;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        handlerRef.current?.(lastPayload, lastEvent);
      }, debounceMs);
    };

    const listeners = eventList.map((evt) => {
      const fn = (payload) => schedule(evt, payload);
      socket.on(evt, fn);
      return [evt, fn];
    });

    const onConnect = () => {
      if (hasConnectedOnce && resyncOnReconnect) {
        schedule('reconnect', null);
      }
      hasConnectedOnce = true;
    };

    if (resyncOnReconnect) {
      socket.on('connect', onConnect);
    }

    return () => {
      if (timer) clearTimeout(timer);
      for (const [evt, fn] of listeners) {
        socket.off(evt, fn);
      }
      if (resyncOnReconnect) {
        socket.off('connect', onConnect);
      }
    };
  }, [socket, eventsKey, debounceMs, enabled, resyncOnReconnect]);
}

// Singleton ref-counted socket connection for the read-only /public namespace
let publicSocket = null;
let publicSocketPromise = null;
let publicRefCount = 0;

function acquirePublicSocket() {
  publicRefCount += 1;
  if (publicSocket) return Promise.resolve(publicSocket);
  if (publicSocketPromise) return publicSocketPromise;

  publicSocketPromise = import('socket.io-client')
    .then(({ io }) => {
      if (publicRefCount <= 0) {
        publicSocketPromise = null;
        return null;
      }
      const client = io('/public', {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1200,
        reconnectionDelayMax: 12_000,
      });
      publicSocket = client;
      return client;
    })
    .catch(() => {
      publicSocketPromise = null;
      return null;
    });

  return publicSocketPromise;
}

function releasePublicSocket() {
  publicRefCount = Math.max(0, publicRefCount - 1);
  if (publicRefCount === 0 && publicSocket) {
    publicSocket.disconnect();
    publicSocket = null;
    publicSocketPromise = null;
  }
}

/**
 * Subscribe to sanitized, read-only public catalog invalidation events
 * (no authentication required, zero PII).
 */
export function usePublicCatalogRealtime(onUpdate, options = {}) {
  const { businessId = null, debounceMs = 350, enabled = true } = options;
  const handlerRef = useRef(onUpdate);

  useEffect(() => {
    handlerRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let timer = null;
    let activeClient = null;
    let hasConnectedOnce = false;
    const targetBizId = businessId ? Number(businessId) : null;

    const schedule = (payload) => {
      if (targetBizId && payload?.businessId && Number(payload.businessId) !== targetBizId) {
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        handlerRef.current?.(payload);
      }, debounceMs);
    };

    const onCatalogUpdated = (payload) => schedule(payload);
    const onConnect = () => {
      if (targetBizId && activeClient) {
        activeClient.emit('public:business:watch', targetBizId);
      }
      if (hasConnectedOnce) {
        schedule({ businessId: targetBizId, event: 'reconnect', at: Date.now() });
      }
      hasConnectedOnce = true;
    };

    acquirePublicSocket().then((client) => {
      if (cancelled || !client) return;
      activeClient = client;
      hasConnectedOnce = Boolean(client.connected);
      client.on('catalog:updated', onCatalogUpdated);
      client.on('connect', onConnect);
      if (client.connected && targetBizId) {
        client.emit('public:business:watch', targetBizId);
      }
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (activeClient) {
        activeClient.off('catalog:updated', onCatalogUpdated);
        activeClient.off('connect', onConnect);
      }
      releasePublicSocket();
    };
  }, [businessId, debounceMs, enabled]);
}
