import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Clock,
  Inbox,
  LayoutTemplate,
  Pencil,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  type AppSettings,
  type CategoryItem,
  type DayTemplateItem,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type TemplateBlock,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import {
  addDays,
  formatDisplayDate,
  formatTimeDisplay,
  getLocalDateStr,
  hasTimeOverlap,
} from '../utils/date';
import { CategoryIcon } from './CategoryIcon';

interface TasksTemplatesViewProps {
  tasks: TaskItem[];
  categories: CategoryItem[];
  templates: DayTemplateItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onEditTask: (task: TaskItem) => void;
  onStartFocus: (task: TaskItem) => void;
  onToast: (msg: string) => void;
}

export function TasksTemplatesView({
  tasks,
  categories,
  templates,
  settings,
  t,
  onEditTask,
  onStartFocus,
  onToast,
}: TasksTemplatesViewProps) {
  const [subTab, setSubTab] = useState<'tasks' | 'templates'>('tasks');

  // Task Filters
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Template Editor Modal state
  const [editingTemplate, setEditingTemplate] = useState<DayTemplateItem | null>(null);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);

  // Apply Template Modal state
  const [applyingTemplate, setApplyingTemplate] = useState<DayTemplateItem | null>(null);

  const today = getLocalDateStr();
  const categoryMap = useMemo(() => {
    const map = new Map<number, CategoryItem>();
    for (const c of categories) {
      if (c.id !== undefined) map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const inboxTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.isInbox && task.status !== 'done')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((task) => {
        if (q && !task.title.toLowerCase().includes(q)) return false;
        if (filterCat !== 'all' && String(task.categoryId ?? '') !== filterCat) return false;
        if (filterPriority !== 'all' && task.priority !== filterPriority) return false;
        if (filterStatus !== 'all' && task.status !== filterStatus) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return (b.date || '').localeCompare(a.date || '') || b.createdAt.localeCompare(a.createdAt);
      });
  }, [tasks, search, filterCat, filterPriority, filterStatus]);

  const toggleDone = async (task: TaskItem) => {
    if (task.id === undefined) return;
    await db.tasks.update(task.id, {
      status: task.status === 'done' ? 'todo' : 'done',
    });
  };

  const moveToToday = async (task: TaskItem) => {
    if (task.id === undefined) return;
    await db.tasks.update(task.id, {
      isInbox: false,
      date: today,
      status: 'todo',
    });
  };

  const deleteTask = async (task: TaskItem) => {
    if (task.id === undefined) return;
    await db.tasks.delete(task.id);
  };

  const deleteTemplate = async (tpl: DayTemplateItem) => {
    if (tpl.id === undefined) return;
    await db.dayTemplates.delete(tpl.id);
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-surface-900">
        <button
          type="button"
          onClick={() => setSubTab('tasks')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
            subTab === 'tasks'
              ? 'bg-white text-blue-600 shadow-sm dark:bg-surface-800 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Inbox className="h-4 w-4" aria-hidden="true" />
          {t('subtabInboxTasks')}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
            subTab === 'templates'
              ? 'bg-white text-blue-600 shadow-sm dark:bg-surface-800 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <LayoutTemplate className="h-4 w-4" aria-hidden="true" />
          {t('subtabTemplates')}
        </button>
      </div>

      {subTab === 'tasks' ? (
        <div className="space-y-5">
          {/* Quick Brain Dump Inbox */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500/15 text-purple-500">
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('inboxSectionTitle')}
                </h2>
              </div>
              <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
                {inboxTasks.length}
              </span>
            </div>

            {inboxTasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t('inboxEmpty')}
              </p>
            ) : (
              <div className="space-y-2">
                {inboxTasks.map((task) => {
                  const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {task.title}
                        </p>
                        {cat && (
                          <span
                            className="mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                            style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                          >
                            <CategoryIcon name={cat.icon} className="h-3 w-3" />
                            {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveToToday(task)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-blue-500/15 px-2.5 text-xs font-semibold text-blue-600 hover:bg-blue-500/25 dark:text-blue-400"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">{t('moveToToday')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={t('edit')}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200/70 dark:hover:bg-surface-700"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTask(task)}
                          aria-label={t('delete')}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* All Tasks Filterable List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
            <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
              {t('allTasksTitle')}
            </h2>

            {/* Search & Filters */}
            <div className="mb-4 space-y-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchTasksPlaceholder')}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pe-3.5 ps-10 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label={t('filterCategory')}
                  value={filterCat}
                  onChange={(e) => setFilterCat(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200"
                >
                  <option value="all">{t('filterCategory')}: {t('all')}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t('filterPriority')}
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200"
                >
                  <option value="all">{t('filterPriority')}: {t('all')}</option>
                  <option value="top3">{t('priorityTop3')}</option>
                  <option value="high">{t('priorityHigh')}</option>
                  <option value="normal">{t('priorityNormal')}</option>
                </select>

                <select
                  aria-label={t('filterStatus')}
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200"
                >
                  <option value="all">{t('filterStatus')}: {t('all')}</option>
                  <option value="todo">{t('statusTodo')}</option>
                  <option value="done">{t('statusDone')}</option>
                  <option value="rolled">{t('statusRolled')}</option>
                </select>
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t('noMatchingTasks')}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredTasks.map((task) => {
                  const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
                  const isDone = task.status === 'done';
                  const statusLabelMap: Record<TaskStatus, string> = {
                    todo: t('statusTodo'),
                    done: t('statusDone'),
                    rolled: t('statusRolled'),
                  };

                  return (
                    <div
                      key={task.id}
                      className={`flex items-center gap-2.5 rounded-2xl border p-3 ${
                        isDone
                          ? 'border-slate-200/70 bg-slate-50 opacity-70 dark:border-slate-800/70 dark:bg-surface-950/40'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-850'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDone(task)}
                        aria-label={t('statusDone')}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-surface-800"
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                            isDone
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-slate-400 dark:border-slate-500'
                          }`}
                        >
                          {isDone && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p
                            className={`truncate text-sm font-semibold ${
                              isDone
                                ? 'text-slate-500 line-through dark:text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {task.title}
                          </p>
                          {task.priority === 'top3' && (
                            <Star
                              className="h-3.5 w-3.5 fill-amber-500 text-amber-500"
                              aria-hidden="true"
                            />
                          )}
                          {task.status === 'rolled' && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-surface-700 dark:text-slate-300">
                              {statusLabelMap.rolled}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          {task.isInbox ? (
                            <span className="text-purple-500">{t('rolloverInbox')}</span>
                          ) : (
                            task.date && (
                              <span>{formatDisplayDate(task.date, settings.language)}</span>
                            )
                          )}
                          {task.startTime && (
                            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatTimeDisplay(task.startTime, settings.language)}
                            </span>
                          )}
                          {cat && (
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                              style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                            >
                              {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onStartFocus(task)}
                            aria-label={t('focusBtn')}
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-blue-500 hover:bg-blue-500/15"
                          >
                            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={t('edit')}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-surface-700"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTask(task)}
                          aria-label={t('delete')}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Day Templates Sub-Tab */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('subtabTemplates')}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingTemplate(null);
                setShowTemplateEditor(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('createTemplate')}
            </button>
          </div>

          {templates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-surface-900">
              <LayoutTemplate className="mx-auto mb-2 h-7 w-7 text-blue-500" aria-hidden="true" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('noTemplatesYet')}</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {tpl.name}
                        </h3>
                        {tpl.description && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {tpl.description}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {t('blocksCount', { count: tpl.blocks.length })}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {tpl.blocks.slice(0, 4).map((b, idx) => {
                        const cat = b.categoryId ? categoryMap.get(b.categoryId) : undefined;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-surface-850"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: cat?.color ?? '#3B82F6' }}
                              />
                              <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {b.title}
                              </span>
                            </div>
                            <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                              {b.startTime}
                              {b.endTime ? `–${b.endTime}` : ''}
                            </span>
                          </div>
                        );
                      })}
                      {tpl.blocks.length > 4 && (
                        <p className="text-xs text-slate-400">+{tpl.blocks.length - 4} more...</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setApplyingTemplate(tpl)}
                      className="min-h-[44px] flex-1 rounded-xl bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-500"
                    >
                      {t('applyTemplateBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplate(tpl);
                        setShowTemplateEditor(true);
                      }}
                      aria-label={t('edit')}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-surface-800 dark:text-slate-300"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTemplate(tpl)}
                      aria-label={t('delete')}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Template Create/Edit Modal */}
      {showTemplateEditor && (
        <TemplateEditorModal
          template={editingTemplate}
          categories={categories}
          settings={settings}
          t={t}
          onClose={() => {
            setShowTemplateEditor(false);
            setEditingTemplate(null);
          }}
        />
      )}

      {/* Apply Template Modal with Conflict Detection */}
      {applyingTemplate && (
        <ApplyTemplateModal
          template={applyingTemplate}
          allTasks={tasks}
          settings={settings}
          t={t}
          onClose={() => setApplyingTemplate(null)}
          onApplied={(dateStr) => {
            onToast(
              t('templateAppliedToast', {
                date: formatDisplayDate(dateStr, settings.language),
              })
            );
            setApplyingTemplate(null);
          }}
        />
      )}
    </div>
  );
}

/* ---------- Template Editor Modal ---------- */
function TemplateEditorModal({
  template,
  categories,
  settings,
  t,
  onClose,
}: {
  template: DayTemplateItem | null;
  categories: CategoryItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
}) {
  const [name, setName] = useState(template?.name ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [blocks, setBlocks] = useState<TemplateBlock[]>(
    template?.blocks && template.blocks.length > 0
      ? template.blocks
      : [
          {
            title: '',
            startTime: '09:00',
            endTime: '11:00',
            categoryId: categories[0]?.id ?? null,
            priority: 'top3',
          },
        ]
  );
  const [saving, setSaving] = useState(false);

  const addBlock = () => {
    setBlocks((prev) => [
      ...prev,
      {
        title: '',
        startTime: '12:00',
        endTime: '13:00',
        categoryId: categories[0]?.id ?? null,
        priority: 'normal',
      },
    ]);
  };

  const updateBlock = (idx: number, patch: Partial<TemplateBlock>) => {
    setBlocks((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const removeBlock = (idx: number) => {
    setBlocks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validBlocks = blocks.filter((b) => b.title.trim().length > 0);
    if (!name.trim() || validBlocks.length === 0 || saving) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        blocks: validBlocks.map((b) => ({ ...b, title: b.title.trim() })),
      };
      if (template?.id !== undefined) {
        await db.dayTemplates.update(template.id, payload);
      } else {
        await db.dayTemplates.add(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {template ? t('editTemplate') : t('createTemplate')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-surface-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('templateNameLabel')}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('templateNamePlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('templateDescLabel')}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('templateDescPlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('templateBlocksTitle')}
              </span>
              <button
                type="button"
                onClick={addBlock}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-500/15 px-2.5 text-xs font-semibold text-blue-600 dark:text-blue-400"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('addBlockBtn')}
              </button>
            </div>

            <div className="space-y-3">
              {blocks.map((block, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={block.title}
                      onChange={(e) => updateBlock(idx, { title: e.target.value })}
                      placeholder={t('taskTitlePlaceholder')}
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    />
                    {blocks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBlock(idx)}
                        aria-label={t('delete')}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={block.startTime}
                      onChange={(e) => updateBlock(idx, { startTime: e.target.value })}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    />
                    <input
                      type="time"
                      value={block.endTime}
                      onChange={(e) => updateBlock(idx, { endTime: e.target.value })}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={block.categoryId ? String(block.categoryId) : ''}
                      onChange={(e) =>
                        updateBlock(idx, {
                          categoryId: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    >
                      <option value="">{t('none')}</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={block.priority}
                      onChange={(e) =>
                        updateBlock(idx, { priority: e.target.value as TaskPriority })
                      }
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    >
                      <option value="top3">{t('priorityTop3')}</option>
                      <option value="high">{t('priorityHigh')}</option>
                      <option value="normal">{t('priorityNormal')}</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-40"
            >
              {t('save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- Apply Template Modal ---------- */
function ApplyTemplateModal({
  template,
  allTasks,
  settings,
  t,
  onClose,
  onApplied,
}: {
  template: DayTemplateItem;
  allTasks: TaskItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
  onApplied: (dateStr: string) => void;
}) {
  const today = getLocalDateStr();
  const tomorrow = addDays(today, 1);

  const [targetDate, setTargetDate] = useState(today);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [applying, setApplying] = useState(false);

  const existingOnDate = useMemo(
    () => allTasks.filter((task) => !task.isInbox && task.date === targetDate && task.status !== 'rolled'),
    [allTasks, targetDate]
  );

  // Detect conflicting blocks when merging
  const conflictingIndexes = useMemo(() => {
    const conflicts = new Set<number>();
    if (mode !== 'merge') return conflicts;
    template.blocks.forEach((b, idx) => {
      const overlaps = existingOnDate.some((existing) =>
        hasTimeOverlap(b.startTime, b.endTime, existing.startTime, existing.endTime)
      );
      if (overlaps) conflicts.add(idx);
    });
    return conflicts;
  }, [template.blocks, existingOnDate, mode]);

  const handleConfirmApply = async () => {
    if (applying) return;
    setApplying(true);
    try {
      await db.transaction('rw', db.tasks, async () => {
        if (mode === 'replace') {
          const toRemove = await db.tasks
            .where('date')
            .equals(targetDate)
            .filter((task) => !task.isInbox)
            .primaryKeys();
          if (toRemove.length > 0) {
            await db.tasks.bulkDelete(toRemove);
          }
        }
        await db.tasks.bulkAdd(
          template.blocks.map((b) => ({
            title: b.title,
            date: targetDate,
            startTime: b.startTime || null,
            endTime: b.endTime || null,
            categoryId: b.categoryId ?? null,
            priority: b.priority,
            status: 'todo' as const,
            focusMinutes: 0,
            isInbox: false,
            createdAt: new Date().toISOString(),
          }))
        );
      });
      onApplied(targetDate);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('applyTemplateTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{template.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-surface-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Date Selection */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('dateLabel')}
            </label>
            <div className="mb-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetDate(today)}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold ${
                  targetDate === today
                    ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {t('today')}
              </button>
              <button
                type="button"
                onClick={() => setTargetDate(tomorrow)}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold ${
                  targetDate === tomorrow
                    ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {t('tomorrow')}
              </button>
            </div>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => e.target.value && setTargetDate(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
            />
          </div>

          {/* Merge vs Replace */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('merge')}
              className={`rounded-2xl border p-3 text-start transition-colors ${
                mode === 'merge'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-surface-850'
              }`}
            >
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {t('applyModeMerge')}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {t('applyModeMergeDesc')}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setMode('replace')}
              className={`rounded-2xl border p-3 text-start transition-colors ${
                mode === 'replace'
                  ? 'border-rose-500 bg-rose-500/10'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-surface-850'
              }`}
            >
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {t('applyModeReplace')}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {t('applyModeReplaceDesc')}
              </p>
            </button>
          </div>

          {/* Conflict Warning */}
          {mode === 'merge' && conflictingIndexes.size > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300">
              <div className="flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t('conflictWarningTitle', { count: conflictingIndexes.size })}
              </div>
              <p className="mt-1 text-[11px] opacity-90">{t('conflictWarningDesc')}</p>
            </div>
          )}

          {/* Block Preview */}
          <div className="space-y-1.5">
            {template.blocks.map((block, idx) => {
              const isConflict = conflictingIndexes.has(idx);
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    isConflict
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-200'
                  }`}
                >
                  <span className="truncate font-semibold">{block.title}</span>
                  <span className="ms-2 shrink-0 text-[11px] opacity-80">
                    {formatTimeDisplay(block.startTime, settings.language)}
                    {block.endTime ? ` – ${formatTimeDisplay(block.endTime, settings.language)}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 pb-safe dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={applying}
            onClick={handleConfirmApply}
            className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-40"
          >
            {t('applyTemplateBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
