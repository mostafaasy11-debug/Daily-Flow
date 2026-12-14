import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  db,
  type AppSettings,
  type CategoryItem,
  type HabitItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import { getShortWeekdayNames, type HabitFrequency } from '../utils/date';

interface HabitModalProps {
  habit: HabitItem | null;
  categories: CategoryItem[];
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
}

export function HabitModal({ habit, categories, settings, t, onClose }: HabitModalProps) {
  const [title, setTitle] = useState(habit?.title ?? '');
  const [frequency, setFrequency] = useState<HabitFrequency>(habit?.frequency ?? 'daily');
  const [customDays, setCustomDays] = useState<number[]>(habit?.customDays ?? [0, 1, 2, 3, 4]);
  const [categoryId, setCategoryId] = useState<string>(
    habit?.categoryId ? String(habit.categoryId) : ''
  );
  const [saving, setSaving] = useState(false);

  const weekdays = getShortWeekdayNames(settings.language);

  const toggleDay = (dayIdx: number) => {
    setCustomDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        frequency,
        customDays: frequency === 'custom' ? customDays : undefined,
        categoryId: categoryId ? Number(categoryId) : null,
      };
      if (habit?.id !== undefined) {
        await db.habits.update(habit.id, payload);
      } else {
        await db.habits.add({
          ...payload,
          currentStreak: 0,
          bestStreak: 0,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (habit?.id === undefined || saving) return;
    if (!window.confirm(t('deleteHabitConfirm'))) return;
    setSaving(true);
    try {
      await db.transaction('rw', db.habits, db.habitLogs, async () => {
        await db.habitLogs.where('habitId').equals(habit.id!).delete();
        await db.habits.delete(habit.id!);
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={habit ? t('edit') : t('addHabit')}
    >
      <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 pb-safe dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {habit ? t('edit') : t('addHabit')}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('habitTitleLabel')}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('habitTitlePlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('habitFreqLabel')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['daily', t('freqDaily')],
                  ['weekdays', t('freqWeekdays')],
                  ['custom', t('freqCustom')],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFrequency(val)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                    frequency === val
                      ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {frequency === 'custom' && (
            <div className="grid grid-cols-7 gap-1.5">
              {weekdays.map((dayName, idx) => {
                const active = customDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-surface-850 dark:text-slate-400'
                    }`}
                  >
                    {dayName}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('categoryLabel')}
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
            >
              <option value="">{t('none')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {habit?.id !== undefined ? (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-500/15 px-3.5 text-sm font-semibold text-rose-600 hover:bg-rose-500/25 dark:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('delete')}
              </button>
            ) : (
              <div />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={!title.trim() || saving}
                className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-40"
              >
                {t('save')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
