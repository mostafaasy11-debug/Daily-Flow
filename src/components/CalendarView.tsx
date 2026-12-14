import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Play,
  Plus,
  Star,
} from 'lucide-react';
import {
  db,
  type AppSettings,
  type CategoryItem,
  type TaskItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import {
  addDays,
  formatDisplayDate,
  formatMonthYear,
  formatTimeDisplay,
  getLocalDateStr,
  getMonthGrid,
  getShortWeekdayNames,
  getWeekDates,
  parseLocalDate,
  timeToMinutes,
} from '../utils/date';

interface CalendarViewProps {
  tasks: TaskItem[];
  categories: CategoryItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onEditTask: (task: TaskItem) => void;
  onStartFocus: (task: TaskItem) => void;
  onAddTaskForDate: (dateStr: string) => void;
}

export function CalendarView({
  tasks,
  categories,
  settings,
  t,
  onEditTask,
  onStartFocus,
  onAddTaskForDate,
}: CalendarViewProps) {
  const today = getLocalDateStr();
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const selectedParsed = parseLocalDate(selectedDate);
  const viewYear = selectedParsed.getFullYear();
  const viewMonth = selectedParsed.getMonth();

  const weekdays = getShortWeekdayNames(settings.language);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const monthCells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const categoryMap = useMemo(() => {
    const map = new Map<number, CategoryItem>();
    for (const c of categories) {
      if (c.id !== undefined) map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const task of tasks) {
      if (task.isInbox || !task.date || task.status === 'rolled') continue;
      const list = map.get(task.date) ?? [];
      list.push(task);
      map.set(task.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const am = timeToMinutes(a.startTime);
        const bm = timeToMinutes(b.startTime);
        if (am !== null && bm !== null) return am - bm;
        if (am !== null) return -1;
        if (bm !== null) return 1;
        return 0;
      });
    }
    return map;
  }, [tasks]);

  const selectedTasks = tasksByDate.get(selectedDate) ?? [];

  const stepCalendar = (direction: -1 | 1) => {
    if (mode === 'week') {
      setSelectedDate(addDays(selectedDate, direction * 7));
    } else {
      const next = new Date(viewYear, viewMonth + direction, 1, 12, 0, 0);
      setSelectedDate(getLocalDateStr(next));
    }
  };

  const toggleDone = async (task: TaskItem) => {
    if (task.id === undefined) return;
    await db.tasks.update(task.id, {
      status: task.status === 'done' ? 'todo' : 'done',
    });
  };

  const renderCategoryDots = (dateStr: string) => {
    const list = tasksByDate.get(dateStr) ?? [];
    if (list.length === 0) return null;
    const colors = Array.from(
      new Set(
        list.map((task) => {
          const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
          return cat?.color ?? '#3B82F6';
        })
      )
    ).slice(0, 4);

    return (
      <div className="mt-1 flex items-center justify-center gap-1">
        {colors.map((color, idx) => (
          <span
            key={idx}
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-surface-900">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => stepCalendar(-1)}
            aria-label={t('back')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
          <span className="min-w-[130px] text-center text-sm font-bold text-slate-900 dark:text-white">
            {formatMonthYear(viewYear, viewMonth, settings.language)}
          </span>
          <button
            type="button"
            onClick={() => stepCalendar(1)}
            aria-label={t('next')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className="min-h-[40px] rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-surface-800 dark:text-slate-200"
          >
            {t('today')}
          </button>
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-surface-850">
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'week'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-surface-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t('viewWeek')}
            </button>
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'month'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-surface-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t('viewMonth')}
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        {/* Weekday Labels */}
        <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {weekdays.map((day, idx) => (
            <div key={idx} className="py-1">
              {day}
            </div>
          ))}
        </div>

        {mode === 'week' ? (
          <div className="grid grid-cols-7 gap-1.5">
            {weekDates.map((dateStr) => {
              const d = parseLocalDate(dateStr);
              const isToday = dateStr === today;
              const isSelected = dateStr === selectedDate;
              const dayTasks = tasksByDate.get(dateStr) ?? [];

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex min-h-[76px] flex-col items-center justify-between rounded-2xl border p-2 transition-all ${
                    isSelected
                      ? 'border-blue-500 bg-blue-600 text-white shadow-sm'
                      : isToday
                      ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200/80 bg-slate-50 text-slate-800 hover:border-slate-300 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-200'
                  }`}
                >
                  <span className="text-base font-bold">{d.getDate()}</span>
                  <div className="w-full">
                    {renderCategoryDots(dateStr)}
                    {dayTasks.length > 0 && (
                      <p
                        className={`mt-1 text-[10px] font-semibold ${
                          isSelected ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        {dayTasks.length}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {monthCells.map(({ date: dateStr, inMonth }) => {
              const d = parseLocalDate(dateStr);
              const isToday = dateStr === today;
              const isSelected = dateStr === selectedDate;

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border p-1 transition-colors ${
                    isSelected
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : isToday
                      ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : inMonth
                      ? 'border-transparent text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-surface-850'
                      : 'border-transparent text-slate-400 opacity-45 dark:text-slate-600'
                  }`}
                >
                  <span className="text-xs font-bold">{d.getDate()}</span>
                  {renderCategoryDots(dateStr)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Day Schedule */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {formatDisplayDate(selectedDate, settings.language, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </h3>
          <button
            type="button"
            onClick={() => onAddTaskForDate(selectedDate)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-blue-500/15 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-500/25 dark:text-blue-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('add')}
          </button>
        </div>

        {selectedTasks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t('noTasksForDay')}
          </p>
        ) : (
          <div className="space-y-2">
            {selectedTasks.map((task) => {
              const cat = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
              const isDone = task.status === 'done';
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850"
                  style={{
                    borderInlineStartWidth: '4px',
                    borderInlineStartColor: cat?.color ?? '#3B82F6',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleDone(task)}
                    aria-label={t('statusDone')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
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
                    <div className="flex items-center gap-1.5">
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
                          className="h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-500"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {task.startTime && (
                        <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatTimeDisplay(task.startTime, settings.language)}
                          {task.endTime
                            ? ` – ${formatTimeDisplay(task.endTime, settings.language)}`
                            : ''}
                        </span>
                      )}
                      {cat && (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[11px] font-medium"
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
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-200/70 dark:hover:bg-surface-700"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
