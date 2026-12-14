import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BatteryLow,
  BookOpen,
  Clock,
  CloudLightning,
  Flame,
  Meh,
  Smile,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSettings,
  CategoryItem,
  DailyReviewItem,
  HabitItem,
  HabitLogItem,
  ReviewMood,
  TaskItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import {
  addDays,
  formatDisplayDate,
  formatMinutesAsHours,
  getLocalDateStr,
} from '../utils/date';

interface ProgressViewProps {
  tasks: TaskItem[];
  categories: CategoryItem[];
  habits: HabitItem[];
  habitLogs: HabitLogItem[];
  reviews: DailyReviewItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

function MoodBadge({
  mood,
  t,
}: {
  mood: ReviewMood;
  t: (key: TranslationKey) => string;
}) {
  const styles: Record<ReviewMood, { cls: string; label: TranslationKey }> = {
    great: { cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', label: 'moodGreat' },
    good: { cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400', label: 'moodGood' },
    okay: { cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', label: 'moodOkay' },
    tired: { cls: 'bg-purple-500/15 text-purple-600 dark:text-purple-400', label: 'moodTired' },
    stressed: { cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400', label: 'moodStressed' },
  };
  const cfg = styles[mood];
  const Icon =
    mood === 'great'
      ? Sparkles
      : mood === 'good'
      ? Smile
      : mood === 'okay'
      ? Meh
      : mood === 'tired'
      ? BatteryLow
      : CloudLightning;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {t(cfg.label)}
    </span>
  );
}

export default function ProgressView({
  tasks,
  categories,
  habits,
  habitLogs,
  reviews,
  settings,
  t,
}: ProgressViewProps) {
  const today = getLocalDateStr();
  const last7Dates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)),
    [today]
  );

  const categoryMap = useMemo(() => {
    const map = new Map<number, CategoryItem>();
    for (const c of categories) {
      if (c.id !== undefined) map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const weeklyChartData = useMemo(() => {
    return last7Dates.map((dateStr) => {
      const dayTasks = tasks.filter((task) => !task.isInbox && task.date === dateStr);
      const completed = dayTasks.filter((task) => task.status === 'done').length;
      return {
        date: dateStr,
        label: formatDisplayDate(dateStr, settings.language, { weekday: 'short' }),
        planned: dayTasks.length,
        completed,
      };
    });
  }, [tasks, last7Dates, settings.language]);

  const totalFocusMinutes = useMemo(
    () => tasks.reduce((sum, task) => sum + (task.focusMinutes || 0), 0),
    [tasks]
  );

  const avgCompletion = useMemo(() => {
    if (reviews.length > 0) {
      const total = reviews.reduce((sum, r) => sum + r.completionRate, 0);
      return Math.round(total / reviews.length);
    }
    const scheduled = tasks.filter((task) => !task.isInbox);
    if (scheduled.length === 0) return 0;
    const done = scheduled.filter((task) => task.status === 'done').length;
    return Math.round((done / scheduled.length) * 100);
  }, [reviews, tasks]);

  const topStreak = useMemo(
    () => habits.reduce((max, h) => Math.max(max, h.currentStreak || 0), 0),
    [habits]
  );

  const habitLogSet = useMemo(() => {
    const set = new Set<string>();
    for (const log of habitLogs) {
      if (log.completed) set.add(`${log.habitId}_${log.date}`);
    }
    return set;
  }, [habitLogs]);

  const sortedReviews = useMemo(
    () => [...reviews].sort((a, b) => b.date.localeCompare(a.date)),
    [reviews]
  );

  const isDark = settings.theme === 'dark';

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-surface-900">
          <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-500">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {formatMinutesAsHours(totalFocusMinutes, settings.language)}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {t('progressFocusTotal')}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-surface-900">
          <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {avgCompletion}%
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {t('progressAvgCompletion')}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-surface-900">
          <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
            <Award className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {t('streakDays', { count: topStreak })}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {t('progressActiveStreaks')}
          </p>
        </div>
      </div>

      {/* Weekly Task Completion Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">
          {t('progressWeeklyChart')}
        </h2>
        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: isDark ? '#f8fafc' : '#0f172a',
                }}
              />
              <Bar
                dataKey="planned"
                name={t('chartPlanned')}
                fill={isDark ? '#334155' : '#cbd5e1'}
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="completed"
                name={t('chartCompleted')}
                fill="#10B981"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Habit Streak Cards */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center gap-2">
          <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('progressHabitStreaks')}
          </h2>
        </div>

        {habits.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t('noHabitsYet')}
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {habits.map((habit) => {
              const cat = habit.categoryId ? categoryMap.get(habit.categoryId) : undefined;
              return (
                <div
                  key={habit.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-surface-850"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {habit.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {t('bestStreak', { count: habit.bestStreak })}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs font-bold text-orange-600 dark:text-orange-400">
                      <Flame className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      {t('streakDays', { count: habit.currentStreak })}
                    </span>
                  </div>

                  {/* Last 7 days mini activity dots */}
                  <div className="mt-3 flex items-center justify-between gap-1">
                    {last7Dates.map((d) => {
                      const done = habit.id !== undefined && habitLogSet.has(`${habit.id}_${d}`);
                      return (
                        <div key={d} className="flex flex-col items-center gap-1">
                          <span
                            className="h-3.5 w-3.5 rounded-full transition-colors"
                            style={{
                              backgroundColor: done
                                ? cat?.color ?? '#10B981'
                                : isDark
                                ? '#1e293b'
                                : '#e2e8f0',
                            }}
                          />
                          <span className="text-[9px] text-slate-400">
                            {formatDisplayDate(d, settings.language, { weekday: 'narrow' })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Scrollable History of Past Daily Reviews */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-3 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-indigo-500" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('progressReviewsHistory')}
          </h2>
        </div>

        {sortedReviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t('progressNoReviews')}
          </p>
        ) : (
          <div className="max-h-96 space-y-2.5 overflow-y-auto pe-1">
            {sortedReviews.map((rev) => (
              <div
                key={rev.id ?? rev.date}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-surface-850"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatDisplayDate(rev.date, settings.language, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <MoodBadge mood={rev.mood} t={t} />
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-surface-700 dark:text-slate-200">
                      {rev.completionRate}%
                    </span>
                  </div>
                </div>

                {rev.note && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {rev.note}
                  </p>
                )}

                {rev.rolledOverCount > 0 && (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {t('rolledCountLabel', { count: rev.rolledOverCount })}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
