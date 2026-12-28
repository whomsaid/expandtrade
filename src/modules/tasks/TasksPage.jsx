import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  Clock,
  Megaphone,
  MessageSquare,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import UserAvatar from '../../components/UserAvatar.jsx';
import { formatDate } from '../../utils/format.js';
import { useExpandableList } from '../../utils/listOrder.js';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';

function toUtcIsoDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateRange(preset, customFrom, customTo) {
  if (preset === 'custom') {
    let from = customFrom || '';
    let to = customTo || '';
    if (from && to && from > to) {
      const tmp = from;
      from = to;
      to = tmp;
    }
    return { from, to };
  }
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = toUtcIsoDate(todayUtc);
  if (preset === 'today') {
    return { from: todayStr, to: todayStr };
  }
  if (preset === '7d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 6);
    return { from: toUtcIsoDate(start), to: todayStr };
  }
  if (preset === '30d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 29);
    return { from: toUtcIsoDate(start), to: todayStr };
  }
  return { from: '', to: '' };
}

function extractIsoDay(raw) {
  if (!raw) return '';
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  const s = String(raw).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function inDateRange(dayKey, from, to) {
  if (!from && !to) return true;
  if (!dayKey) return false;
  if (from && dayKey < from) return false;
  if (to && dayKey > to) return false;
  return true;
}

export default function TasksPage() {
  const { t } = useTranslation();
  const { activeBusinessId, socket, hasPermission } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [members, setMembers] = useState([]);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', assigned_to_user_id: '', priority: 'medium', deadline: '' });
  const [annForm, setAnnForm] = useState({ title: '', body: '' });
  const [datePreset, setDatePreset] = useState('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async (signal) => {
    if (!activeBusinessId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setError('');
      const reqConfig = signal instanceof AbortSignal ? { signal } : undefined;
      const [tRes, aRes, memRes] = await Promise.all([
        api.get('/tasks', reqConfig),
        api.get('/announcements', reqConfig),
        hasPermission('employees.view') ? api.get('/members', reqConfig) : Promise.resolve({ data: { members: [] } }),
      ]);
      setTasks(tRes.data.tasks || []);
      setAnnouncements(aRes.data.announcements || []);
      setMembers(memRes.data.members || []);
    } catch (err) {
      if (!err?.isCanceled) setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, hasPermission]);

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return undefined;
    const onUpdate = () => loadAll();
    socket.on('task:updated', onUpdate);
    socket.on('announcement:created', onUpdate);
    return () => {
      socket.off('task:updated', onUpdate);
      socket.off('announcement:created', onUpdate);
    };
  }, [socket, loadAll]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (saving) return;
    setModalError('');
    setSaving(true);
    try {
      await api.post('/tasks', taskForm);
      setShowTaskModal(false);
      setTaskForm({ title: '', description: '', assigned_to_user_id: '', priority: 'medium', deadline: '' });
      await loadAll();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAnn = async (e) => {
    e.preventDefault();
    if (saving) return;
    setModalError('');
    setSaving(true);
    try {
      await api.post('/announcements', annForm);
      setShowAnnModal(false);
      setAnnForm({ title: '', body: '' });
      await loadAll();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    setError('');
    try {
      await api.patch(`/tasks/${id}`, { status });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const dateRange = useMemo(
    () => getDateRange(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      const dayKey = extractIsoDay(task.deadline) || extractIsoDay(task.created_at);
      return inDateRange(dayKey, dateRange.from, dateRange.to);
    });
  }, [tasks, statusFilter, dateRange.from, dateRange.to]);

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((a) =>
      inDateRange(extractIsoDay(a.created_at), dateRange.from, dateRange.to)
    );
  }, [announcements, dateRange.from, dateRange.to]);

  const hasActiveFilters = datePreset !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setStatusFilter('all');
  };

  const tasksBox = useExpandableList(filteredTasks, { initialLimit: 8, sortNewest: true });
  const announcementsBox = useExpandableList(filteredAnnouncements, { initialLimit: 6, sortNewest: true });

  const datePresets = [
    { id: 'all', label: t('tasks.presetAll') },
    { id: 'today', label: t('tasks.presetToday') },
    { id: '7d', label: t('tasks.preset7d') },
    { id: '30d', label: t('tasks.preset30d') },
    { id: 'custom', label: t('tasks.presetCustom') },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B192C] dark:text-sky-400 shrink-0">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#0B192C] dark:text-slate-100 leading-tight">
              {t('tasks.title')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('tasks.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/app/messages"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{t('tasks.openChatLink')}</span>
          </Link>
          {hasPermission('tasks.manage') && (
            <>
              <button
                type="button"
                onClick={() => { setModalError(''); setShowAnnModal(true); }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <Megaphone className="w-3.5 h-3.5" />
                {t('tasks.postAnnouncement')}
              </button>
              <button
                type="button"
                data-shortcut-new="true"
                onClick={() => { setModalError(''); setShowTaskModal(true); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('tasks.assignTask')}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
          {error}
        </div>
      )}

      {/* Date & Status Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <div
              role="tablist"
              aria-label={t('tasks.dateFilterAria')}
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
                    className={`px-2.5 py-1 font-medium rounded-md transition-colors whitespace-nowrap ${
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

            <select
              aria-label={t('tasks.statusFilterAria')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">{t('tasks.allStatuses')}</option>
              <option value="pending">{t('status.pending')}</option>
              <option value="in_progress">{t('status.in_progress')}</option>
              <option value="completed">{t('status.completed')}</option>
              <option value="cancelled">{t('status.cancelled')}</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('common.clearFilters')}</span>
            </button>
          )}
        </div>

        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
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

      {/* Balanced Tasks + Announcements Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tasks List */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              <span>{t('tasks.teamTasks', { count: filteredTasks.length })}</span>
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading && tasks.length === 0 ? (
              <DataSkeleton variant="list" rows={4} className="border-0 rounded-none" />
            ) : filteredTasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500 space-y-2">
                <p>{hasActiveFilters ? t('tasks.noFilteredTasks') : t('tasks.noTasks')}</p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t('common.clearFilters')}</span>
                  </button>
                )}
              </div>
            ) : (
              tasksBox.visibleItems.map((task) => {
                const priorityLabel = {
                  low: t('tasks.priorityLow'),
                  medium: t('tasks.priorityMedium'),
                  high: t('tasks.priorityHigh'),
                  urgent: t('tasks.priorityUrgent'),
                }[task.priority] || task.priority;
                return (
                  <div key={task.id} className="py-3.5 space-y-2 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-slate-600 dark:text-slate-300 break-words">
                            {task.description}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5">
                            {task.assigned_to_name && (
                              <UserAvatar src={task.assigned_to_avatar} name={task.assigned_to_name} size="xs" />
                            )}
                            <span>{task.assigned_to_name || t('tasks.unassigned')}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{priorityLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>{formatDate(task.deadline)}</span>
                          </span>
                        </div>
                      </div>
                      <select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task.id, e.target.value)}
                        className="self-start px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs shrink-0"
                      >
                        <option value="pending">{t('status.pending')}</option>
                        <option value="in_progress">{t('status.in_progress')}</option>
                        <option value="completed">{t('status.completed')}</option>
                        <option value="cancelled">{t('status.cancelled')}</option>
                      </select>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <ViewMoreFooter
            totalCount={tasksBox.totalCount}
            visibleCount={tasksBox.visibleCount}
            initialLimit={8}
            expanded={tasksBox.expanded}
            onToggle={tasksBox.toggleExpanded}
            className="-mx-5 -mb-5 rounded-b-xl"
          />
        </div>

        {/* Announcements Column */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{t('tasks.announcementsTitle')}</span>
            </h2>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
              {filteredAnnouncements.length}
            </span>
          </div>

          {loading && announcements.length === 0 ? (
            <DataSkeleton variant="list" rows={3} className="border-0 rounded-none" />
          ) : filteredAnnouncements.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
              {hasActiveFilters ? t('tasks.noFilteredAnnouncements') : t('tasks.noAnnouncements')}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {announcementsBox.visibleItems.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                      <span className="break-words">{a.title}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 font-normal tabular-nums shrink-0">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDate(a.created_at)}</span>
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                      {a.body}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      {t('tasks.postedBy', { name: a.author_name })}
                    </div>
                  </div>
                ))}
              </div>
              <ViewMoreFooter
                totalCount={announcementsBox.totalCount}
                visibleCount={announcementsBox.visibleCount}
                initialLimit={6}
                expanded={announcementsBox.expanded}
                onToggle={announcementsBox.toggleExpanded}
                className="-mx-5 -mb-5 rounded-b-xl"
              />
            </>
          )}
        </div>
      </div>

      {showTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto animate-scale-in">
            <h2 className="text-base font-bold text-[#0B192C] dark:text-slate-100">{t('tasks.taskModalTitle')}</h2>
            {modalError && <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">{modalError}</div>}
            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <input required placeholder={t('tasks.taskTitlePlaceholder')} value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <textarea rows={2} placeholder={t('tasks.descriptionPlaceholder')} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select value={taskForm.assigned_to_user_id} onChange={(e) => setTaskForm({ ...taskForm, assigned_to_user_id: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  <option value="">{t('tasks.unassigned')}</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
                </select>
                <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  <option value="low">{t('tasks.priorityLow')}</option>
                  <option value="medium">{t('tasks.priorityMedium')}</option>
                  <option value="high">{t('tasks.priorityHigh')}</option>
                  <option value="urgent">{t('tasks.priorityUrgent')}</option>
                </select>
              </div>
              <input type="date" value={taskForm.deadline} onChange={(e) => setTaskForm({ ...taskForm, deadline: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={saving} onClick={() => setShowTaskModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('common.cancel')}</button>
                <button type="submit" disabled={saving} className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50">{saving ? t('common.saving') : t('tasks.createTask')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAnnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 animate-scale-in">
            <h2 className="text-base font-bold text-[#0B192C] dark:text-slate-100">{t('tasks.annModalTitle')}</h2>
            {modalError && <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">{modalError}</div>}
            <form onSubmit={handleCreateAnn} className="space-y-3 text-xs">
              <input required placeholder={t('tasks.annHeadlinePlaceholder')} value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <textarea required rows={3} placeholder={t('tasks.annBodyPlaceholder')} value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={saving} onClick={() => setShowAnnModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('common.cancel')}</button>
                <button type="submit" disabled={saving} className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50">{saving ? t('common.saving') : t('tasks.publish')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
