import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import i18n, { normalizeLanguage, setAppLanguage } from '../i18n.js';
import { signInWithGooglePopup, signOutFirebase } from '../lib/firebase.ts';
import {
  api,
  clearApiWorkspaceContext,
  invalidateApiCache,
  setApiWorkspaceContext,
} from '../services/api.js';

const SESSION_SNAPSHOT_KEY = 'bta_session_snap_v1';

function getTokenFingerprint(tok) {
  if (!tok || typeof tok !== 'string') return '';
  return `${tok.length}:${tok.slice(-16)}`;
}

function readWarmSessionSnapshot(activeToken) {
  if (!activeToken || typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_SNAPSHOT_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (!snap || snap.fp !== getTokenFingerprint(activeToken) || !snap.user || snap.user.must_change_password) {
      return null;
    }
    return snap;
  } catch {
    return null;
  }
}

function writeWarmSessionSnapshot(activeToken, payload) {
  if (!activeToken || typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      SESSION_SNAPSHOT_KEY,
      JSON.stringify({
        fp: getTokenFingerprint(activeToken),
        user: payload.user || null,
        memberships: Array.isArray(payload.memberships) ? payload.memberships : [],
        workspace: payload.workspace || null,
        savedAt: Date.now(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function clearWarmSessionSnapshot() {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(SESSION_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

const AuthContext = createContext(null);

function resolveTargetBusinessId(membershipsList = [], preferredId = null) {
  if (!Array.isArray(membershipsList) || membershipsList.length === 0) return null;
  const saved = Number(
    preferredId ||
      localStorage.getItem('biztrade_business_id') ||
      localStorage.getItem('bizflow_business_id') ||
      0
  );
  const matched = membershipsList.find((m) => Number(m.business_id) === saved);
  return Number((matched || membershipsList[0]).business_id) || null;
}

export function AuthProvider({ children }) {
  const initialTokenRef = useRef(
    localStorage.getItem('biztrade_token') || localStorage.getItem('bizflow_token') || ''
  );
  const initialSnapshotRef = useRef(readWarmSessionSnapshot(initialTokenRef.current));

  const [token, setToken] = useState(() => {
    const t = initialTokenRef.current;
    if (t) setApiWorkspaceContext({ token: t });
    return t;
  });
  const [user, setUser] = useState(() => initialSnapshotRef.current?.user || null);
  const [memberships, setMemberships] = useState(() => initialSnapshotRef.current?.memberships || []);
  const [activeBusinessId, setActiveBusinessId] = useState(() => {
    const saved = localStorage.getItem('biztrade_business_id') || localStorage.getItem('bizflow_business_id');
    const id = saved
      ? Number(saved)
      : resolveTargetBusinessId(initialSnapshotRef.current?.memberships || []);
    if (id) setApiWorkspaceContext({ businessId: id });
    return id;
  });
  const [activeBranchId, setActiveBranchId] = useState(() => {
    const saved = localStorage.getItem('biztrade_branch_id') || localStorage.getItem('bizflow_branch_id');
    const id = saved ? Number(saved) : Number(initialSnapshotRef.current?.workspace?.activeBranchId || 0) || null;
    if (id) setApiWorkspaceContext({ branchId: id });
    return id;
  });
  const [workspace, setWorkspace] = useState(() => initialSnapshotRef.current?.workspace || null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [language, setLanguage] = useState(() =>
    normalizeLanguage(localStorage.getItem('biztrade_lang') || localStorage.getItem('bizflow_lang') || i18n.language || 'en')
  );
  const [socket, setSocket] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [loading, setLoading] = useState(() =>
    Boolean(initialTokenRef.current) && !initialSnapshotRef.current
  );
  const logoutPromiseRef = useRef(null);
  const activeBusinessIdRef = useRef(activeBusinessId);

  useEffect(() => {
    activeBusinessIdRef.current = activeBusinessId;
  }, [activeBusinessId]);

  const applyLanguageLocally = useCallback((lang) => {
    const next = normalizeLanguage(lang);
    setLanguage(next);
    localStorage.setItem('biztrade_lang', next);
    void setAppLanguage(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    return next;
  }, []);

  const syncWorkspaceIds = useCallback((bizId, branchId = null) => {
    const numericBiz = bizId ? Number(bizId) : null;
    const numericBranch = branchId ? Number(branchId) : null;

    if (!numericBiz) {
      localStorage.removeItem('biztrade_business_id');
      localStorage.removeItem('biztrade_branch_id');
      localStorage.removeItem('bizflow_business_id');
      localStorage.removeItem('bizflow_branch_id');
      setApiWorkspaceContext({ businessId: '', branchId: '' });
      setActiveBusinessId(null);
      setActiveBranchId(null);
      return;
    }

    localStorage.setItem('biztrade_business_id', String(numericBiz));
    setApiWorkspaceContext({ businessId: numericBiz });
    setActiveBusinessId(numericBiz);

    if (numericBranch) {
      localStorage.setItem('biztrade_branch_id', String(numericBranch));
      setApiWorkspaceContext({ branchId: numericBranch });
      setActiveBranchId(numericBranch);
    } else if (branchId === null) {
      localStorage.removeItem('biztrade_branch_id');
      localStorage.removeItem('bizflow_branch_id');
      setApiWorkspaceContext({ branchId: '' });
      setActiveBranchId(null);
    }
  }, []);

  const loadWorkspace = useCallback(
    async (bizId, branchIdOverride = null) => {
      if (!bizId) {
        syncWorkspaceIds(null, null);
        setWorkspace(null);
        return null;
      }

      const numericBiz = Number(bizId);
      const numericBranch = branchIdOverride ? Number(branchIdOverride) : null;
      // Set business header synchronously BEFORE firing any workspace requests
      syncWorkspaceIds(numericBiz, numericBranch || undefined);
      setWorkspaceLoading(true);
      try {
        const { data } = await api.get('/businesses/current', {
          headers: {
            'x-business-id': String(numericBiz),
            ...(numericBranch ? { 'x-branch-id': String(numericBranch) } : {}),
          },
        });
        setWorkspace(data);
        const resolvedBizId = Number(data?.business?.id || numericBiz);
        const resolvedBranch = Number(data?.activeBranchId || data?.branches?.[0]?.id || numericBranch || 0) || null;
        syncWorkspaceIds(resolvedBizId, resolvedBranch);
        return data;
      } catch {
        // Keep activeBusinessId intact if user has a valid assigned membership so subsequent retries keep x-business-id
        setWorkspace(null);
        return null;
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [syncWorkspaceIds]
  );

  const refreshNotifications = useCallback(async () => {
    if (!(localStorage.getItem('biztrade_token') || localStorage.getItem('bizflow_token'))) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore silently
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const activeToken = localStorage.getItem('biztrade_token') || localStorage.getItem('bizflow_token');
    if (!activeToken) {
      clearApiWorkspaceContext();
      setLoading(false);
      return null;
    }
    localStorage.setItem('biztrade_token', activeToken);
    setApiWorkspaceContext({ token: activeToken });

    const savedBiz = Number(
      localStorage.getItem('biztrade_business_id') || localStorage.getItem('bizflow_business_id') || 0
    );
    const savedBranch = Number(
      localStorage.getItem('biztrade_branch_id') || localStorage.getItem('bizflow_branch_id') || 0
    );

    // Speculatively pre-fetch workspace + notifications alongside /auth/me when a saved business exists
    const speculativeWorkspacePromise = savedBiz
      ? api
          .get('/businesses/current', {
            headers: {
              'x-business-id': String(savedBiz),
              ...(savedBranch ? { 'x-branch-id': String(savedBranch) } : {}),
            },
          })
          .then((r) => r.data)
          .catch(() => null)
      : Promise.resolve(null);

    try {
      const [{ data }, speculativeWorkspace] = await Promise.all([
        api.get('/auth/me'),
        speculativeWorkspacePromise,
      ]);
      const membershipsList = data.memberships || [];
      setUser(data.user);
      setSessions(data.sessions || []);
      if (data.user?.preferred_language) {
        applyLanguageLocally(data.user.preferred_language);
      }
      setMemberships(membershipsList);

      if (!data.user?.must_change_password) {
        const targetBiz = resolveTargetBusinessId(membershipsList);
        if (targetBiz) {
          syncWorkspaceIds(targetBiz, undefined);
        }
        setLoading(false);

        if (targetBiz && speculativeWorkspace && Number(speculativeWorkspace?.business?.id) === Number(targetBiz)) {
          setWorkspace(speculativeWorkspace);
          const resolvedBranch =
            Number(speculativeWorkspace?.activeBranchId || speculativeWorkspace?.branches?.[0]?.id || savedBranch || 0) ||
            null;
          syncWorkspaceIds(targetBiz, resolvedBranch);
          writeWarmSessionSnapshot(activeToken, {
            user: data.user,
            memberships: membershipsList,
            workspace: speculativeWorkspace,
          });
          refreshNotifications();
        } else {
          const [loadedWs] = await Promise.all([loadWorkspace(targetBiz), refreshNotifications()]);
          writeWarmSessionSnapshot(activeToken, {
            user: data.user,
            memberships: membershipsList,
            workspace: loadedWs || null,
          });
        }
      } else {
        clearWarmSessionSnapshot();
        syncWorkspaceIds(null, null);
        setWorkspace(null);
        setNotifications([]);
        setLoading(false);
      }
      return data;
    } catch {
      clearWarmSessionSnapshot();
      clearApiWorkspaceContext();
      localStorage.removeItem('biztrade_token');
      localStorage.removeItem('biztrade_business_id');
      localStorage.removeItem('biztrade_branch_id');
      localStorage.removeItem('bizflow_token');
      localStorage.removeItem('bizflow_business_id');
      localStorage.removeItem('bizflow_branch_id');
      setToken('');
      setUser(null);
      setSessions([]);
      setMemberships([]);
      setActiveBusinessId(null);
      setActiveBranchId(null);
      setWorkspace(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyLanguageLocally, loadWorkspace, refreshNotifications, syncWorkspaceIds]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const onUnauthorized = () => {
      clearWarmSessionSnapshot();
      clearApiWorkspaceContext();
      setToken('');
      setUser(null);
      setSessions([]);
      setMemberships([]);
      setActiveBusinessId(null);
      setActiveBranchId(null);
      setWorkspace(null);
      setNotifications([]);
    };
    window.addEventListener('biztrade:unauthorized', onUnauthorized);
    return () => window.removeEventListener('biztrade:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setSocketConnected(false);
      return undefined;
    }
    let cancelled = false;
    let client = null;

    import('socket.io-client')
      .then(({ io }) => {
        if (cancelled) return;
        client = io({
          auth: { token },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 10_000,
        });

        let hasConnectedOnce = false;
        client.on('connect', () => {
          setSocketConnected(true);
          if (activeBusinessIdRef.current) {
            client.emit('business:join', activeBusinessIdRef.current);
          }
          if (hasConnectedOnce) {
            refreshNotifications();
          }
          hasConnectedOnce = true;
        });
        client.on('disconnect', () => {
          setSocketConnected(false);
        });
        client.on('connect_error', () => {
          setSocketConnected(false);
        });
        client.on('notification:new', (notif) => {
          if (!notif) return;
          setNotifications((prev) => {
            if (notif.id && prev.some((item) => item.id === notif.id)) {
              return prev;
            }
            return [notif, ...prev].slice(0, 100);
          });
        });

        setSocket(client);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (client) {
        client.disconnect();
      }
      setSocketConnected(false);
    };
  }, [token]);

  useEffect(() => {
    if (socket && socket.connected && activeBusinessId) {
      socket.emit('business:join', activeBusinessId);
    }
  }, [socket, activeBusinessId]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('biztrade_token', data.token);
    setApiWorkspaceContext({ token: data.token });
    setToken(data.token);
    setUser(data.user);
    if (data.user?.preferred_language) {
      applyLanguageLocally(data.user.preferred_language);
    }
    const membershipsList = data.memberships || [];
    setMemberships(membershipsList);
    invalidateApiCache();

    if (!data.user?.must_change_password) {
      const targetBiz = resolveTargetBusinessId(membershipsList);
      if (targetBiz) {
        syncWorkspaceIds(targetBiz, undefined);
        await loadWorkspace(targetBiz);
      } else {
        syncWorkspaceIds(null, null);
        setWorkspace(null);
      }
      refreshNotifications();
    } else {
      syncWorkspaceIds(null, null);
      setWorkspace(null);
      setNotifications([]);
    }
    return data;
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithGooglePopup();
    const idToken = await cred.user.getIdToken();
    const { data } = await api.post(
      '/auth/firebase-google',
      {},
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    await completeSession(data.token, data.user, data.memberships || []);
    return data;
  };

  const completeSession = async (newToken, newUser, newMemberships = []) => {
    localStorage.setItem('biztrade_token', newToken);
    setApiWorkspaceContext({ token: newToken });
    setToken(newToken);
    setUser(newUser);
    if (newUser?.preferred_language) {
      applyLanguageLocally(newUser.preferred_language);
    }
    setMemberships(newMemberships);
    invalidateApiCache();

    if (!newUser?.must_change_password) {
      const targetBiz = resolveTargetBusinessId(newMemberships);
      if (targetBiz) {
        syncWorkspaceIds(targetBiz, undefined);
        const [loadedWs] = await Promise.all([loadWorkspace(targetBiz), refreshNotifications()]);
        writeWarmSessionSnapshot(newToken, {
          user: newUser,
          memberships: newMemberships,
          workspace: loadedWs || null,
        });
      } else {
        syncWorkspaceIds(null, null);
        setWorkspace(null);
        writeWarmSessionSnapshot(newToken, {
          user: newUser,
          memberships: newMemberships,
          workspace: null,
        });
        refreshNotifications();
      }
    } else {
      clearWarmSessionSnapshot();
      syncWorkspaceIds(null, null);
      setWorkspace(null);
    }
  };

  const logout = async () => {
    if (logoutPromiseRef.current) {
      return logoutPromiseRef.current;
    }
    const activeToken =
      token || localStorage.getItem('biztrade_token') || localStorage.getItem('bizflow_token') || '';

    // Clear client workspace, storage, cache, and socket synchronously for instant logout UX
    clearWarmSessionSnapshot();
    clearApiWorkspaceContext();
    invalidateApiCache();
    localStorage.removeItem('biztrade_token');
    localStorage.removeItem('biztrade_business_id');
    localStorage.removeItem('biztrade_branch_id');
    localStorage.removeItem('bizflow_token');
    localStorage.removeItem('bizflow_business_id');
    localStorage.removeItem('bizflow_branch_id');
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    setToken('');
    setUser(null);
    setSessions([]);
    setMemberships([]);
    setActiveBusinessId(null);
    setActiveBranchId(null);
    setWorkspace(null);
    setNotifications([]);

    void signOutFirebase();

    if (!activeToken) return Promise.resolve();

    const revokePromise = fetch('/api/auth/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${activeToken}`,
        'Content-Type': 'application/json',
      },
      keepalive: true,
    })
      .catch(() => {})
      .finally(() => {
        logoutPromiseRef.current = null;
      });
    logoutPromiseRef.current = revokePromise;
    return Promise.resolve();
  };

  const switchBusiness = async (bizId) => {
    const numericBiz = Number(bizId);
    if (!numericBiz) return;
    invalidateApiCache();
    localStorage.removeItem('biztrade_branch_id');
    localStorage.removeItem('bizflow_branch_id');
    await loadWorkspace(numericBiz, null);
  };

  const switchBranch = async (branchId) => {
    invalidateApiCache();
    await loadWorkspace(activeBusinessId, Number(branchId));
  };

  const changeLanguage = useCallback(
    async (lang) => {
      const next = applyLanguageLocally(lang);
      const activeToken = localStorage.getItem('biztrade_token') || localStorage.getItem('bizflow_token');
      if (activeToken) {
        setUser((prev) => (prev ? { ...prev, preferred_language: next } : prev));
        try {
          await api.patch('/auth/language', { preferred_language: next });
        } catch {
          // ignore network error; local selection remains active
        }
      }
      return next;
    },
    [applyLanguageLocally]
  );

  const hasPermission = (permKey) => {
    if (user?.is_platform_admin) return true;
    if (!workspace?.membership) return false;
    if (['business_owner', 'business_admin'].includes(workspace.membership.role_code)) return true;
    return Boolean(workspace.permissions?.includes(permKey));
  };

  const updateUserFields = useCallback((fields) => {
    setUser((prev) => (prev ? { ...prev, ...fields } : prev));
  }, []);

  const savePreferences = useCallback(
    async (patch) => {
      const { data } = await api.put('/auth/preferences', patch);
      if (data?.user) {
        setUser(data.user);
        if (data.user.preferred_language) {
          applyLanguageLocally(data.user.preferred_language);
        }
      } else if (data?.dashboard_preferences) {
        setUser((prev) => (prev ? { ...prev, dashboard_preferences: data.dashboard_preferences } : prev));
      }
      return data;
    },
    [applyLanguageLocally]
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        sessions,
        memberships,
        activeBusinessId,
        activeBranchId,
        workspace,
        workspaceLoading,
        notifications,
        language,
        socket,
        socketConnected,
        loading,
        login,
        loginWithGoogle,
        logout,
        completeSession,
        refreshMe,
        refreshNotifications,
        loadWorkspace,
        switchBusiness,
        switchBranch,
        changeLanguage,
        hasPermission,
        updateUserFields,
        savePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
