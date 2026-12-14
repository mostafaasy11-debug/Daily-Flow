import { useState } from 'react';
import {
  ArrowRight,
  BatteryLow,
  Check,
  CloudLightning,
  Inbox,
  LayoutTemplate,
  Meh,
  Moon,
  Plus,
  Smile,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  toggleHabitForDate,
  type AppSettings,
  type DailyReviewItem,
  type DayTemplateItem,
  type HabitItem,
  type HabitLogItem,
  type ReviewMood,
  type TaskItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import { addDays, isHabitScheduledOn } from '../utils/date';

interface ShutdownWizardModalProps {
  today: string;
  todayTasks: TaskItem[];
  tomorrowTasks: TaskItem[];
  habits: HabitItem[];
  todayHabitLogs: HabitLogItem[];
  templates: DayTemplateItem[];
  existingReview: DailyReviewItem | undefined;
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

const MOOD_OPTIONS: Array<{
  value: ReviewMood;
  labelKey: TranslationKey;
  color: string;
}> = [
  { value: 'great', labelKey: 'moodGreat', color: 'text-emerald-500 border-emerald-500 bg-emerald-500/15' },
  { value: 'good', labelKey: 'moodGood', color: 'text-blue-500 border-blue-500 bg-blue-500/15' },
  { value: 'okay', labelKey: 'moodOkay', color: 'text-amber-500 border-amber-500 bg-amber-500/15' },
  { value: 'tired', labelKey: 'moodTired', color: 'text-purple-500 border-purple-500 bg-purple-500/15' },
  { value: 'stressed', labelKey: 'moodStressed', color: 'text-rose-500 border-rose-500 bg-rose-500/15' },
];

function MoodIcon({ mood, className = 'h-5 w-5' }: { mood: ReviewMood; className?: string }) {
  switch (mood) {
    case 'great':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'good':
      return <Smile className={className} aria-hidden="true" />;
    case 'okay':
      return <Meh className={className} aria-hidden="true" />;
    case 'tired':
      return <BatteryLow className={className} aria-hidden="true" />;
    case 'stressed':
      return <CloudLightning className={className} aria-hidden="true" />;
  }
}

export function ShutdownWizardModal({
  today,
  todayTasks,
  tomorrowTasks,
  habits,
  todayHabitLogs,
  templates,
  existingReview,
  t,
  onClose,
  onSaved,
}: ShutdownWizardModalProps) {
  const tomorrow = addDays(today, 1);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [rolledOverCount, setRolledOverCount] = useState<number>(
    existingReview?.rolledOverCount ?? 0
  );
  const [mood, setMood] = useState<ReviewMood>(existingReview?.mood ?? 'good');
  const [note, setNote] = useState<string>(existingReview?.note ?? '');
  const [quickTomorrowTitle, setQuickTomorrowTitle] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const unfinishedToday = todayTasks.filter((task) => task.status === 'todo');
  const totalEvaluatedToday = todayTasks.length;
  const doneToday = todayTasks.filter((task) => task.status === 'done').length;
  const completionRate =
    totalEvaluatedToday > 0 ? Math.round((doneToday / totalEvaluatedToday) * 100) : 100;

  const scheduledHabits = habits.filter((h) =>
    isHabitScheduledOn(h.frequency, today, h.customDays)
  );
  const completedHabitIds = new Set(
    todayHabitLogs.filter((l) => l.completed).map((l) => l.habitId)
  );

  const activeTomorrowTasks = tomorrowTasks.filter((task) => task.status !== 'rolled');

  const handleRollToTomorrow = async (task: TaskItem) => {
    if (task.id === undefined || busy) return;
    setBusy(true);
    try {
      await db.transaction('rw', db.tasks, async () => {
        await db.tasks.update(task.id!, { status: 'rolled' });
        await db.tasks.add({
          title: task.title,
          date: tomorrow,
          startTime: task.startTime,
          endTime: task.endTime,
          priority: task.priority,
          categoryId: task.categoryId,
          status: 'todo',
          focusMinutes: 0,
          isInbox: false,
          createdAt: new Date().toISOString(),
        });
      });
      setRolledOverCount((c) => c + 1);
    } finally {
      setBusy(false);
    }
  };

  const handleMoveToInbox = async (task: TaskItem) => {
    if (task.id === undefined || busy) return;
    setBusy(true);
    try {
      await db.tasks.update(task.id, {
        isInbox: true,
        date: '',
        startTime: null,
        endTime: null,
        status: 'todo',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    if (task.id === undefined || busy) return;
    setBusy(true);
    try {
      await db.tasks.delete(task.id);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyTemplateTomorrow = async () => {
    const template = templates.find((tpl) => String(tpl.id) === selectedTemplateId);
    if (!template || busy) return;
    setBusy(true);
    try {
      await db.tasks.bulkAdd(
        template.blocks.map((b) => ({
          title: b.title,
          date: tomorrow,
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
      setSelectedTemplateId('');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAddTomorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTomorrowTitle.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await db.tasks.add({
        title: trimmed,
        date: tomorrow,
        startTime: null,
        endTime: null,
        priority: 'normal',
        categoryId: null,
        status: 'todo',
        focusMinutes: 0,
        isInbox: false,
        createdAt: new Date().toISOString(),
      });
      setQuickTomorrowTitle('');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTomorrowTop3 = async (task: TaskItem) => {
    if (task.id === undefined) return;
    await db.tasks.update(task.id, {
      priority: task.priority === 'top3' ? 'normal' : 'top3',
    });
  };

  const handleFinishDay = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const existing = await db.dailyReviews.where('date').equals(today).first();
      const reviewRecord: DailyReviewItem = {
        ...(existing?.id !== undefined ? { id: existing.id } : {}),
        date: today,
        completionRate,
        mood,
        note: note.trim(),
        rolledOverCount,
      };
      await db.dailyReviews.put(reviewRecord);
      onSaved(t('shutdownSavedToast'));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('shutdownWizardTitle')}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
              <Moon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('shutdownWizardTitle')}
            </h2>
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

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-surface-950/60">
          {(
            [
              [1, t('shutdownStep1')],
              [2, t('shutdownStep2')],
              [3, t('shutdownStep3')],
            ] as const
          ).map(([idx, label]) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              className={`min-h-[38px] rounded-xl px-2 text-xs font-semibold transition-colors ${
                step === idx
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 dark:bg-surface-850 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {step === 1 && (
            <div className="space-y-3">
              {unfinishedToday.length === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                  <Check className="mb-2 h-8 w-8 text-emerald-500" aria-hidden="true" />
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    {t('shutdownAllDone')}
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('shutdownUnfinishedDesc')}
                  </p>
                  {unfinishedToday.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850"
                    >
                      <p className="mb-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {task.title}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRollToTomorrow(task)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-blue-500/15 px-2 text-xs font-semibold text-blue-600 hover:bg-blue-500/25 dark:text-blue-400"
                        >
                          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                          {t('rolloverTomorrow')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleMoveToInbox(task)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-amber-500/15 px-2 text-xs font-semibold text-amber-600 hover:bg-amber-500/25 dark:text-amber-400"
                        >
                          <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('rolloverInbox')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteTask(task)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-rose-500/15 px-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/25 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('rolloverDelete')}
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {/* Completion Rate Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-surface-850">
                <div className="mb-2 flex items-center justify-between text-sm font-semibold">
                  <span className="text-slate-700 dark:text-slate-200">
                    {t('shutdownCompletionRate')}
                  </span>
                  <span className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                    {completionRate}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-surface-700">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all"
                    style={{ width: `${completionRate}%` }}
                  />
                </div>
              </div>

              {/* Habits Quick Check-in */}
              {scheduledHabits.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('shutdownHabitsCheckin')}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {scheduledHabits.map((h) => {
                      const done = h.id !== undefined && completedHabitIds.has(h.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => h.id !== undefined && toggleHabitForDate(h.id, today)}
                          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                            done
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-300'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {h.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mood Selector */}
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('shutdownMoodPrompt')}
                </h3>
                <div className="grid grid-cols-5 gap-2">
                  {MOOD_OPTIONS.map((opt) => {
                    const selected = mood === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMood(opt.value)}
                        className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-[11px] font-semibold transition-colors ${
                          selected
                            ? opt.color
                            : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-400'
                        }`}
                      >
                        <MoodIcon mood={opt.value} />
                        <span className="truncate">{t(opt.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1-Line Reflection */}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('shutdownNoteLabel')}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('shutdownNotePlaceholder')}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('shutdownPrepDesc')}</p>

              {/* Apply Template to Tomorrow */}
              {templates.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850">
                  <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <LayoutTemplate className="h-4 w-4 text-blue-500" aria-hidden="true" />
                    {t('shutdownApplyTemplateTomorrow')}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedTemplateId}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    >
                      <option value="">—</option>
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({tpl.blocks.length})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedTemplateId || busy}
                      onClick={handleApplyTemplateTomorrow}
                      className="min-h-[44px] rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      {t('apply')}
                    </button>
                  </div>
                </div>
              )}

              {/* Quick add for tomorrow */}
              <form onSubmit={handleQuickAddTomorrow} className="flex gap-2">
                <input
                  type="text"
                  value={quickTomorrowTitle}
                  onChange={(e) => setQuickTomorrowTitle(e.target.value)}
                  placeholder={t('shutdownQuickAddTomorrow')}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!quickTomorrowTitle.trim() || busy}
                  aria-label={t('add')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white disabled:opacity-40"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
              </form>

              {/* Tomorrow tasks list with Top 3 star toggle */}
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('shutdownTomorrowTasks')}
                </h3>
                {activeTomorrowTasks.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    {t('shutdownNoTomorrowTasks')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeTomorrowTasks.map((task) => {
                      const isTop3 = task.priority === 'top3';
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleToggleTomorrowTop3(task)}
                          className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-start transition-colors ${
                            isTop3
                              ? 'border-amber-500/40 bg-amber-500/10'
                              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-850'
                          }`}
                        >
                          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {task.title}
                          </span>
                          <Star
                            className={`h-5 w-5 shrink-0 ${
                              isTop3 ? 'fill-amber-500 text-amber-500' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 pb-safe dark:border-slate-800">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200"
            >
              {t('back')}
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              {t('next')}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleFinishDay}
              className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {t('shutdownFinishBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
