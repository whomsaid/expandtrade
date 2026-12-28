import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  Check,
  CheckCheck,
  CheckSquare,
  Filter,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import UserAvatar from '../../components/UserAvatar.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import { formatDate, formatDateTime } from '../../utils/format.js';

function toLocalIsoDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPresetDates(preset) {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = toLocalIsoDate(todayUtc);
  if (preset === 'today') {
    return { from: todayStr, to: todayStr };
  }
  if (preset === 'yesterday') {
    const y = new Date(todayUtc);
    y.setUTCDate(y.getUTCDate() - 1);
    const yStr = toLocalIsoDate(y);
    return { from: yStr, to: yStr };
  }
  if (preset === '7d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 6);
    return { from: toLocalIsoDate(start), to: todayStr };
  }
  if (preset === '30d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 29);
    return { from: toLocalIsoDate(start), to: todayStr };
  }
  return { from: '', to: '' };
}

function getMessageDayKey(raw) {
  if (!raw) return '';
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  const s = String(raw).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function formatDayLabel(dayKey, t) {
  if (!dayKey) return '';
  const { from: todayKey } = getPresetDates('today');
  const { from: yesterdayKey } = getPresetDates('yesterday');
  if (dayKey === todayKey) return t('messages.dayToday');
  if (dayKey === yesterdayKey) return t('messages.dayYesterday');
  return formatDate(`${dayKey}T00:00:00Z`);
}

function formatMessageTime(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  const iso = s.includes('T') ? s : `${s.replace(' ', 'T')}${s.endsWith('Z') ? '' : 'Z'}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateTime(raw);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function MessagesPage() {
  const { t } = useTranslation();
  const { user, activeBusinessId, socket, hasPermission } = useAuth();

  const [messages, setMessages] = useState([]);
  const [colleagues, setColleagues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [datePreset, setDatePreset] = useState('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [channelFilter, setChannelFilter] = useState('all'); // 'all' | 'general' | `user:<id>`
  const [readFilter, setReadFilter] = useState('all'); // 'all' | 'read' | 'unread'
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  // Composer & typing
  const [msgText, setMsgText] = useState('');
  const [recipientUserId, setRecipientUserId] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});

  const lastTypingEmitRef = useRef(0);
  const stopTypingTimerRef = useRef(null);
  const activeRecipientRef = useRef('');
  const streamEndRef = useRef(null);
  const streamContainerRef = useRef(null);
  const shouldScrollRef = useRef(true);

  useEffect(() => {
    activeRecipientRef.current = recipientUserId;
  }, [recipientUserId]);

  // Debounce live search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const effectiveDates = useMemo(() => {
    if (datePreset === 'custom') {
      return { from: customFrom, to: customTo };
    }
    return getPresetDates(datePreset);
  }, [datePreset, customFrom, customTo]);

  const hasActiveFilters = Boolean(
    datePreset !== 'all' ||
      channelFilter !== 'all' ||
      readFilter !== 'all' ||
      searchQuery
  );

  const emitTyping = useCallback(
    (isTyping, targetRecipient = activeRecipientRef.current) => {
      if (!socket || !activeBusinessId) return;
      socket.emit('message:typing', {
        recipientUserId: targetRecipient ? Number(targetRecipient) : null,
        isTyping: Boolean(isTyping),
      });
    },
    [socket, activeBusinessId]
  );

  // Expire stale typing indicators automatically
  useEffect(() => {
    if (Object.keys(typingUsers).length === 0) return undefined;
    const interval = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [uid, info] of Object.entries(next)) {
          if (!info || now - info.at > 4500) {
            delete next[uid];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [typingUsers]);

  // Clear typing status on unmount
  useEffect(() => {
    return () => {
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      if (socket && activeBusinessId) {
        socket.emit('message:typing', {
          recipientUserId: activeRecipientRef.current ? Number(activeRecipientRef.current) : null,
          isTyping: false,
        });
      }
    };
  }, [socket, activeBusinessId]);

  const markMessagesRead = useCallback(async () => {
    if (!activeBusinessId) return;
    try {
      await api.patch('/messages/read');
    } catch {
      // non-fatal
    }
  }, [activeBusinessId]);

  // Load business colleagues once per business
  useEffect(() => {
    if (!activeBusinessId) return undefined;
    const controller = new AbortController();
    api
      .get('/messages/colleagues', { signal: controller.signal })
      .then((res) => {
        setColleagues(res.data?.colleagues || []);
      })
      .catch(() => {
        // Fallback silently; general chat still works
      });
    return () => controller.abort();
  }, [activeBusinessId]);

  const loadMessages = useCallback(
    async (signal) => {
      if (!activeBusinessId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        setError('');
        const params = {};
        if (effectiveDates.from) params.date_from = effectiveDates.from;
        if (effectiveDates.to) params.date_to = effectiveDates.to;
        if (channelFilter === 'general') {
          params.channel_type = 'general';
        } else if (channelFilter.startsWith('user:')) {
          params.recipient_user_id = channelFilter.slice(5);
        }
        if (readFilter === 'read' || readFilter === 'unread') {
          params.read_status = readFilter;
        }
        if (searchQuery) {
          params.search = searchQuery;
        }

        const res = await api.get('/messages', {
          params,
          signal: signal instanceof AbortSignal ? signal : undefined,
        });
        const loaded = res.data?.messages || [];
        setMessages(loaded);
        shouldScrollRef.current = true;

        if (loaded.some((m) => !m.is_read && m.sender_user_id !== user?.id)) {
          markMessagesRead();
        }
      } catch (err) {
        if (!err?.isCanceled) setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [
      activeBusinessId,
      effectiveDates.from,
      effectiveDates.to,
      channelFilter,
      readFilter,
      searchQuery,
      user?.id,
      markMessagesRead,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadMessages(controller.signal);
    return () => controller.abort();
  }, [loadMessages]);

  // Keep scroll pinned to newest message when appropriate
  useEffect(() => {
    if (!shouldScrollRef.current) return;
    shouldScrollRef.current = false;
    streamEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [messages.length]);

  const matchesCurrentFilters = useCallback(
    (msg) => {
      if (!msg) return false;
      const dayKey = getMessageDayKey(msg.created_at);
      if (effectiveDates.from && dayKey && dayKey < effectiveDates.from) return false;
      if (effectiveDates.to && dayKey && dayKey > effectiveDates.to) return false;
      if (channelFilter === 'general' && msg.recipient_user_id) return false;
      if (channelFilter.startsWith('user:')) {
        const targetId = Number(channelFilter.slice(5));
        const isBetween =
          (Number(msg.sender_user_id) === Number(user?.id) && Number(msg.recipient_user_id) === targetId) ||
          (Number(msg.sender_user_id) === targetId && Number(msg.recipient_user_id) === Number(user?.id));
        if (!isBetween) return false;
      }
      if (readFilter === 'read' && !msg.is_read) return false;
      if (readFilter === 'unread' && msg.is_read) return false;
      if (searchQuery) {
        const needle = searchQuery.toLowerCase();
        const hay = `${msg.body || ''} ${msg.sender_name || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    },
    [effectiveDates.from, effectiveDates.to, channelFilter, readFilter, searchQuery, user?.id]
  );

  useEffect(() => {
    if (!socket) return undefined;
    const onNewMsg = (msg) => {
      if (msg.sender_user_id) {
        setTypingUsers((prev) => {
          if (!prev[msg.sender_user_id]) return prev;
          const next = { ...prev };
          delete next[msg.sender_user_id];
          return next;
        });
      }
      const el = streamContainerRef.current;
      const nearBottom = el ? el.scrollHeight - el.scrollTop - el.clientHeight < 140 : true;
      if (matchesCurrentFilters(msg)) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          if (nearBottom || Number(msg.sender_user_id) === Number(user?.id)) {
            shouldScrollRef.current = true;
          }
          return [...prev, msg];
        });
      }
      if (msg.sender_user_id !== user?.id) {
        markMessagesRead();
      }
    };
    const onMsgRead = (evt) => {
      if (!evt?.messageIds?.length) return;
      const idSet = new Set(evt.messageIds);
      setMessages((prev) =>
        prev.map((m) =>
          idSet.has(m.id)
            ? {
                ...m,
                is_read: true,
                read_at: evt.readAt || m.read_at,
                read_by_name: evt.readerName || m.read_by_name,
              }
            : m
        )
      );
    };
    const onTyping = (evt) => {
      if (!evt || Number(evt.businessId) !== Number(activeBusinessId)) return;
      if (Number(evt.userId) === Number(user?.id)) return;
      if (evt.recipientUserId && Number(evt.recipientUserId) !== Number(user?.id)) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        if (evt.isTyping) {
          next[evt.userId] = {
            name: evt.userName || t('tasks.colleagueFallback'),
            isDirect: Boolean(evt.recipientUserId),
            at: Date.now(),
          };
        } else {
          delete next[evt.userId];
        }
        return next;
      });
    };

    socket.on('message:new', onNewMsg);
    socket.on('message:read', onMsgRead);
    socket.on('message:typing', onTyping);
    return () => {
      socket.off('message:new', onNewMsg);
      socket.off('message:read', onMsgRead);
      socket.off('message:typing', onTyping);
    };
  }, [socket, activeBusinessId, user?.id, markMessagesRead, matchesCurrentFilters, t]);

  const handleMessageInputChange = (value) => {
    setMsgText(value);
    if (!value.trim()) {
      if (stopTypingTimerRef.current) {
        clearTimeout(stopTypingTimerRef.current);
        stopTypingTimerRef.current = null;
      }
      emitTyping(false);
      return;
    }
    const now = Date.now();
    if (now - lastTypingEmitRef.current > 1600) {
      lastTypingEmitRef.current = now;
      emitTyping(true);
    }
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    stopTypingTimerRef.current = setTimeout(() => {
      stopTypingTimerRef.current = null;
      emitTyping(false);
    }, 2600);
  };

  const handleRecipientChange = (nextRecipient) => {
    if (recipientUserId !== nextRecipient) {
      emitTyping(false, recipientUserId);
      lastTypingEmitRef.current = 0;
    }
    setRecipientUserId(nextRecipient);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!msgText.trim() || sending) return;
    setError('');
    setSending(true);
    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = null;
    }
    emitTyping(false);
    lastTypingEmitRef.current = 0;
    try {
      await api.post('/messages', {
        body: msgText.trim(),
        channel_type: recipientUserId ? 'direct' : 'general',
        recipient_user_id: recipientUserId ? Number(recipientUserId) : null,
      });
      setMsgText('');
      shouldScrollRef.current = true;
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleChannelFilterChange = (val) => {
    setChannelFilter(val);
    if (val === 'general') {
      handleRecipientChange('');
    } else if (val.startsWith('user:')) {
      handleRecipientChange(val.slice(5));
    }
  };

  const clearFilters = () => {
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setChannelFilter('all');
    setReadFilter('all');
    setSearchInput('');
    setSearchQuery('');
  };

  // Group messages by day for sticky date divider UX
  const groupedMessages = useMemo(() => {
    const groups = [];
    let currentDay = null;
    for (const msg of messages) {
      const dayKey = getMessageDayKey(msg.created_at) || 'unknown';
      if (dayKey !== currentDay) {
        currentDay = dayKey;
        groups.push({ dayKey, label: dayKey === 'unknown' ? '' : formatDayLabel(dayKey, t), items: [msg] });
      } else {
        groups[groups.length - 1].items.push(msg);
      }
    }
    return groups;
  }, [messages, t]);

  const activeWriters = Object.values(typingUsers);
  const writingLabel =
    activeWriters.length === 1
      ? t('tasks.userWriting', { name: activeWriters[0].name })
      : activeWriters.length === 2
        ? t('tasks.twoUsersWriting', { name1: activeWriters[0].name, name2: activeWriters[1].name })
        : activeWriters.length > 2
          ? t('tasks.manyUsersWriting', { count: activeWriters.length })
          : '';

  const sentMessagesCount = messages.filter((m) => Number(m.sender_user_id) === Number(user?.id)).length;
  const readMessagesCount = messages.filter((m) => Number(m.sender_user_id) === Number(user?.id) && m.is_read).length;

  const datePresets = [
    { id: 'all', label: t('messages.presetAll') },
    { id: 'today', label: t('messages.presetToday') },
    { id: 'yesterday', label: t('messages.presetYesterday') },
    { id: '7d', label: t('messages.preset7d') },
    { id: '30d', label: t('messages.preset30d') },
    { id: 'custom', label: t('messages.presetCustom') },
  ];

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/70 text-sky-700 dark:text-sky-400 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#0B192C] dark:text-slate-100 leading-tight">
              {t('messages.title')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('messages.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFiltersMobile((v) => !v)}
            className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{t('common.filter')}</span>
          </button>
          {hasPermission('tasks.view') && (
            <Link
              to="/app/tasks"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{t('messages.goToTasks')}</span>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
          {error}
        </div>
      )}

      {/* Main Dedicated Chat Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col h-[calc(100dvh-13rem)] min-h-[500px] max-h-[820px] overflow-hidden">
        {/* Live Writing/Read Status + Date & Search Filter Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/40 dark:bg-slate-950/30">
          {/* Top metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <MessageSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{t('messages.conversationCount', { count: messages.length })}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-flex gap-0.5 ${activeWriters.length > 0 ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-600'}`}
                  aria-hidden="true"
                >
                  <span className={`w-1 h-1 rounded-full bg-current ${activeWriters.length > 0 ? 'animate-bounce' : ''}`} />
                  <span className={`w-1 h-1 rounded-full bg-current ${activeWriters.length > 0 ? 'animate-bounce [animation-delay:120ms]' : ''}`} />
                  <span className={`w-1 h-1 rounded-full bg-current ${activeWriters.length > 0 ? 'animate-bounce [animation-delay:240ms]' : ''}`} />
                </span>
                <span className={activeWriters.length > 0 ? 'font-medium text-sky-700 dark:text-sky-400' : ''}>
                  {activeWriters.length > 0 ? t('tasks.writingBadge') : t('tasks.writingIdle')}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {sentMessagesCount > 0
                    ? t('tasks.readSummary', { read: readMessagesCount, total: sentMessagesCount })
                    : t('tasks.readState')}
                </span>
              </span>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('common.clearFilters')}</span>
              </button>
            )}
          </div>

          {/* Filter controls row */}
          <div className={`${showFiltersMobile ? 'flex' : 'hidden sm:flex'} flex-col gap-2.5`}>
            <div className="flex flex-wrap items-center gap-2">
              {/* Date preset bar */}
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                <Calendar className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
              </div>
              <div
                role="tablist"
                aria-label={t('messages.dateFilterAria')}
                className="inline-flex flex-wrap p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
              >
                {datePresets.map((preset) => {
                  const active = datePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDatePreset(preset.id)}
                      className={`px-2 py-1 font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Search input */}
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t('messages.searchPlaceholder')}
                  className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label={t('messages.clearSearch')}
                    onClick={() => setSearchInput('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Channel / Colleague filter */}
              <div className="relative inline-flex items-center">
                <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 pointer-events-none" />
                <select
                  aria-label={t('messages.channelFilterAria')}
                  value={channelFilter}
                  onChange={(e) => handleChannelFilterChange(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 max-w-[190px]"
                >
                  <option value="all">{t('messages.filterAllChannels')}</option>
                  <option value="general">{t('messages.filterGeneralOnly')}</option>
                  {colleagues.map((c) => (
                    <option key={c.user_id} value={`user:${c.user_id}`}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Read-status filter */}
              <select
                aria-label={t('messages.readFilterAria')}
                value={readFilter}
                onChange={(e) => setReadFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="all">{t('messages.readAll')}</option>
                <option value="read">{t('messages.readOnly')}</option>
                <option value="unread">{t('messages.unreadOnly')}</option>
              </select>
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span>{t('messages.dateFrom')}</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span>{t('messages.dateTo')}</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Message Stream with Sticky Date Dividers */}
        <div
          ref={streamContainerRef}
          className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-white dark:bg-slate-900"
        >
          {loading && messages.length === 0 ? (
            <DataSkeleton variant="list" rows={6} withAvatar className="border-0 rounded-none" />
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2.5">
              <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                <MessageSquare className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {hasActiveFilters ? t('messages.emptyFiltered') : t('tasks.noMessages')}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('common.clearFilters')}</span>
                </button>
              )}
            </div>
          ) : (
            groupedMessages.map((group) => (
              <div key={group.dayKey} className="space-y-3">
                {group.label && (
                  <div className="sticky top-0 z-10 flex items-center justify-center py-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-slate-100/95 dark:bg-slate-800/95 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-xs shadow-xs">
                      <Calendar className="w-2.5 h-2.5" />
                      <span>{group.label}</span>
                    </span>
                  </div>
                )}

                {group.items.map((m) => {
                  const isMine = Number(m.sender_user_id) === Number(user?.id);
                  return (
                    <div
                      key={m.id}
                      className={`flex gap-2.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isMine && (
                        <div className="shrink-0 pt-0.5">
                          <UserAvatar src={m.sender_avatar} name={m.sender_name} size="xs" />
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 border ${
                          isMine
                            ? 'bg-sky-50 dark:bg-sky-950/45 border-sky-200/80 dark:border-sky-800/70 text-slate-900 dark:text-slate-100 rounded-tr-sm'
                            : 'bg-slate-50 dark:bg-slate-800/75 border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-[11px] text-slate-900 dark:text-slate-100">
                            {isMine ? t('messages.youLabel') : m.sender_name}
                          </span>
                          {m.recipient_user_id && (
                            <span className="text-[10px] font-medium text-sky-700 dark:text-sky-400">
                              → {m.recipient_name || t('tasks.directTag')}
                            </span>
                          )}
                          {m.branch_name && !isMine && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">
                              · {m.branch_name}
                            </span>
                          )}
                        </div>

                        <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                          {m.body}
                        </p>

                        <div
                          className={`flex flex-wrap items-center gap-1.5 text-[10px] tabular-nums pt-0.5 ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <span className="text-slate-400 dark:text-slate-500">
                            {formatMessageTime(m.created_at)}
                          </span>
                          {isMine ? (
                            m.is_read ? (
                              <span
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold"
                                title={m.read_by_name ? t('tasks.readBy', { name: m.read_by_name }) : undefined}
                              >
                                <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {m.read_at ? t('tasks.readAt', { time: formatMessageTime(m.read_at) }) : t('tasks.readState')}
                                  {m.read_by_name ? ` · ${m.read_by_name}` : ''}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 font-medium">
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>{t('tasks.sentState')}</span>
                              </span>
                            )
                          ) : (
                            m.is_read && (
                              <span className="inline-flex items-center gap-1 text-sky-700/80 dark:text-sky-400/80 font-medium">
                                <CheckCheck className="w-3 h-3 shrink-0" />
                                <span>{t('tasks.readState')}</span>
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
          <div ref={streamEndRef} />
        </div>

        {/* Live Writing Indicator Banner */}
        {writingLabel && (
          <div
            role="status"
            aria-live="polite"
            className="px-4 sm:px-5 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 flex items-center gap-2 text-[11px] font-medium text-sky-800 dark:text-sky-300"
          >
            <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-600 dark:bg-sky-400 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-600 dark:bg-sky-400 animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-600 dark:bg-sky-400 animate-bounce [animation-delay:240ms]" />
            </span>
            <span className="truncate">{writingLabel}</span>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSendMessage}
          className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            {colleagues.length > 0 && (
              <select
                aria-label={t('messages.recipientAria')}
                value={recipientUserId}
                onChange={(e) => handleRecipientChange(e.target.value)}
                className="sm:w-52 px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0"
              >
                <option value="">{t('tasks.allTeamChannel')}</option>
                {colleagues.map((c) => (
                  <option key={c.user_id} value={c.user_id}>
                    {t('tasks.directToMember', { name: c.full_name })}
                  </option>
                ))}
              </select>
            )}
            <div className="flex flex-1 min-w-0 gap-2">
              <input
                value={msgText}
                onChange={(e) => handleMessageInputChange(e.target.value)}
                onBlur={() => emitTyping(false)}
                placeholder={t('tasks.messagePlaceholder')}
                className="flex-1 min-w-0 px-3.5 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={sending || !msgText.trim()}
                aria-label={t('messages.sendButton')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0B192C] dark:bg-sky-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50 shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('messages.sendButton')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
