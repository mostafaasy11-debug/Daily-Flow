import { useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  Moon,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  db,
  toggleHabitForDate,
  type AppSettings,
  type CategoryItem,
  type DailyReviewItem,
  type HabitItem,
  type HabitLogItem,
  type TaskItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import {
  formatMinutesAsHours,
  formatTimeDisplay,
  isAfterShutdownTime,
  isHabitScheduledOn,
  timeToMinutes,
} from '../utils/date';
import { CategoryIcon } from './CategoryIcon';

interface TodayViewProps {
  today: string;
  tasks: TaskItem[];
  categories: CategoryItem[];
  habits: HabitItem[];
  todayHabitLogs: HabitLogItem[];
  todayReview: DailyReviewItem | undefined;
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onStartFocus: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onOpenShutdown: () => void;
  onOpenAddHabit: () => void;
  onEditHabit: (habit: HabitItem) => void;
}

export function TodayView({
  today,
  tasks,
  categories,
  habits,
  todayHabitLogs,
  todayReview,
  settings,
  t,
  onStartFocus,
  onEditTask,
  onOpenShutdown,
  onOpenAddHabit,
  onEditHabit,
}: TodayViewProps) {
  const [busyTaskIds, setBusyTaskIds] = useState<Set<number>>(new Set());
  const [busyHabitIds, setBusyHabitIds] = useState<Set<number>>(new Set());

  const categoryMap = new Map<number, CategoryItem>();
  for (const cat of categories) {
    if (cat.id !== undefined) categoryMap.set(cat.id, cat);
  }

  const completedHabitIds = new Set(
    todayHabitLogs.filter((l) => l.completed).map((l) => l.habitId)
  );

  // Exclude rolled-away archival rows from active Today view, keep todo & done
  const activeTodayTasks = tasks.filter((task) => task.status !== 'rolled');
  const top3Tasks = activeTodayTasks.filter((task) => task.priority === 'top3');
  const top3Done = top3Tasks.filter((task) => task.status === 'done').length;

  const timedTasks = activeTodayTasks
    .filter((task) => Boolean(task.startTime))
    .sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));

  const flexibleTasks = activeTodayTasks.filter((task) => !task.startTime);

  const showShutdownReminder = isAfterShutdownTime(settings.shutdownTime) && !todayReview;
  const scheduledHabits = habits.filter((h) =>
    isHabitScheduledOn(h.frequency, today, h.customDays)
  );

  const toggleTaskDone = async (task: TaskItem) => {
    if (task.id === undefined || busyTaskIds.has(task.id)) return;
    setBusyTaskIds((prev) => new Set(prev).add(task.id!));
    try {
      await db.tasks.update(task.id, {
        status: task.status === 'done' ? 'todo' : 'done',
      });
    } finally {
      setBusyTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id!);
        return next;
      });
    }
  };

  const toggleTop3 = async (task: TaskItem) => {
    if (task.id === undefined || busyTaskIds.has(task.id)) return;
    setBusyTaskIds((prev) => new Set(prev).add(task.id!));
    try {
      await db.tasks.update(task.id, {
        priority: task.priority === 'top3' ? 'normal' : 'top3',
      });
    } finally {
      setBusyTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id!);
        return next;
      });
    }
  };

  const handleToggleHabit = async (habit: HabitItem) => {
    if (habit.id === undefined || busyHabitIds.has(habit.id)) return;
    setBusyHabitIds((prev) => new Set(prev).add(habit.id!));
    try {
      await toggleHabitForDate(habit.id, today);
    } finally {
      setBusyHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(habit.id!);
        return next;
      });
    }
  };

  const renderTaskRow = (task: TaskItem, showTimeInline = true) => {
    const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
    const isDone = task.status === 'done';
    const catLabel = cat ? (settings.language === 'ar' ? cat.nameAr : cat.nameEn) : null;

    return (
      <div
        key={task.id}
        className={`group flex items-center gap-3 rounded-2xl border p-3 transition-colors ${
          isDone
            ? 'border-slate-200/70 bg-slate-100/70 opacity-70 dark:border-slate-800/70 dark:bg-surface-900/50'
            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-850'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleTaskDone(task)}
          aria-label={isDone ? t('statusTodo') : t('statusDone')}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
            isDone
              ? 'bg-emerald-500/15 text-emerald-500'
              : 'hover:bg-slate-100 dark:hover:bg-surface-800'
          }`}
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
              isDone
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : 'border-slate-400 dark:border-slate-500'
            }`}
          >
            {isDone && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={`truncate text-sm font-semibold ${
                isDone
                  ? 'text-slate-500 line-through dark:text-slate-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {task.title}
            </p>
            {task.priority === 'top3' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                {t('priorityTop3')}
              </span>
            )}
            {task.priority === 'high' && (
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {t('priorityHigh')}
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {showTimeInline && task.startTime && (
              <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatTimeDisplay(task.startTime, settings.language)}
                {task.endTime ? ` – ${formatTimeDisplay(task.endTime, settings.language)}` : ''}
              </span>
            )}
            {cat && catLabel && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: `${cat.color}20`,
                  color: cat.color,
                }}
              >
                <CategoryIcon name={cat.icon} className="h-3 w-3" />
                {catLabel}
              </span>
            )}
            {task.focusMinutes > 0 && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {formatMinutesAsHours(task.focusMinutes, settings.language)}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => toggleTop3(task)}
            aria-label={t('priorityTop3')}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
              task.priority === 'top3'
                ? 'text-amber-500 hover:bg-amber-500/10'
                : 'text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-surface-800'
            }`}
          >
            <Star
              className={`h-4 w-4 ${task.priority === 'top3' ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>

          {!isDone && (
            <button
              type="button"
              onClick={() => onStartFocus(task)}
              aria-label={t('focusBtn')}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 transition-colors hover:bg-blue-500/20 dark:text-blue-400"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onEditTask(task)}
            aria-label={t('edit')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-surface-800 dark:hover:text-slate-200"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Subtle Evening Shutdown Reminder Banner */}
      {showShutdownReminder && (
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/15 via-purple-500/10 to-blue-500/15 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-500 dark:text-indigo-300">
              <Moon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('shutdownBannerTitle')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t('shutdownBannerSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenShutdown}
            className="min-h-[44px] shrink-0 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
          >
            {t('shutdownBtn')}
          </button>
        </div>
      )}

      {/* Top 3 Priorities Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
              <Star className="h-4 w-4 fill-current" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('top3Title')}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {top3Tasks.length > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-surface-800 dark:text-slate-300">
                {t('top3Count', { done: top3Done, total: top3Tasks.length })}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenShutdown}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                todayReview
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{todayReview ? t('shutdownDoneBadge') : t('shutdownBtn')}</span>
            </button>
          </div>
        </div>

        {top3Tasks.length > 0 && (
          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-surface-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.round((top3Done / top3Tasks.length) * 100)}%` }}
            />
          </div>
        )}

        {top3Tasks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t('top3Empty')}
          </p>
        ) : (
          <div className="space-y-2">{top3Tasks.map((task) => renderTaskRow(task))}</div>
        )}
      </section>

      {/* Daily Habits Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('habitsTitle')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenAddHabit}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-surface-800 dark:text-slate-200 dark:hover:bg-surface-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('addHabit')}
          </button>
        </div>

        {scheduledHabits.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t('noHabitsYet')}
          </p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {scheduledHabits.map((habit) => {
              const checked = habit.id !== undefined && completedHabitIds.has(habit.id);
              const cat = habit.categoryId ? categoryMap.get(habit.categoryId) : undefined;
              return (
                <div
                  key={habit.id}
                  className={`flex min-w-[165px] shrink-0 items-center justify-between gap-2 rounded-2xl border p-2.5 transition-all ${
                    checked
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-surface-850'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleHabit(habit)}
                    className="flex min-h-[44px] flex-1 items-center gap-2.5 text-start"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                        checked
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-400 dark:border-slate-500'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-xs font-semibold ${
                          checked
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {habit.title}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-orange-500">
                          <Flame className="h-3 w-3 fill-current" aria-hidden="true" />
                          {t('streakDays', { count: habit.currentStreak })}
                        </span>
                        {cat && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditHabit(habit)}
                    aria-label={t('edit')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-surface-700 dark:hover:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Time-Blocking Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-500">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('timelineTitle')}
          </h2>
        </div>

        {activeTodayTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center dark:border-slate-700">
            <Sparkles className="mb-2 h-6 w-6 text-blue-500" aria-hidden="true" />
            <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
              {t('noTasksToday')}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {timedTasks.length > 0 && (
              <div className="relative space-y-3 border-s-2 border-slate-200 ps-4 dark:border-slate-800">
                {timedTasks.map((task) => {
                  const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
                  return (
                    <div key={task.id} className="relative">
                      <span
                        className="absolute -start-[23px] top-5 h-3 w-3 rounded-full ring-4 ring-white dark:ring-surface-900"
                        style={{ backgroundColor: cat?.color ?? '#3B82F6' }}
                      />
                      <div className="mb-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {formatTimeDisplay(task.startTime, settings.language)}
                        {task.endTime
                          ? ` – ${formatTimeDisplay(task.endTime, settings.language)}`
                          : ''}
                      </div>
                      {renderTaskRow(task, false)}
                    </div>
                  );
                })}
              </div>
            )}

            {flexibleTasks.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('unscheduledTitle')}
                </h3>
                <div className="space-y-2">
                  {flexibleTasks.map((task) => renderTaskRow(task, false))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
