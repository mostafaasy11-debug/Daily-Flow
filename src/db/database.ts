import Dexie, { type Table } from 'dexie';
import { addDays, getLocalDateStr, isHabitScheduledOn, type HabitFrequency, type Language } from '../utils/date';

export type TaskPriority = 'top3' | 'high' | 'normal';
export type TaskStatus = 'todo' | 'done' | 'rolled';
export type ReviewMood = 'great' | 'good' | 'okay' | 'tired' | 'stressed';
export type AppTheme = 'dark' | 'light';

export interface TaskItem {
  id?: number;
  title: string;
  date: string; // YYYY-MM-DD (empty string when unscheduled inbox)
  startTime: string | null; // HH:mm or null
  endTime: string | null; // HH:mm or null
  priority: TaskPriority;
  categoryId: number | null;
  status: TaskStatus;
  focusMinutes: number;
  isInbox: boolean;
  createdAt: string;
}

export interface CategoryItem {
  id?: number;
  nameEn: string;
  nameAr: string;
  color: string;
  icon: string;
}

export interface HabitItem {
  id?: number;
  title: string;
  frequency: HabitFrequency;
  customDays?: number[]; // 0=Sun..6=Sat for 'custom'
  currentStreak: number;
  bestStreak: number;
  categoryId: number | null;
}

export interface HabitLogItem {
  id?: number;
  habitId: number;
  date: string; // YYYY-MM-DD
  completed: boolean;
}

export interface TemplateBlock {
  title: string;
  startTime: string;
  endTime: string;
  categoryId: number | null;
  priority: TaskPriority;
}

export interface DayTemplateItem {
  id?: number;
  name: string;
  description: string;
  blocks: TemplateBlock[];
}

export interface DailyReviewItem {
  id?: number;
  date: string; // unique YYYY-MM-DD
  completionRate: number;
  mood: ReviewMood;
  note: string;
  rolledOverCount: number;
}

export interface AppSettings {
  id: string; // singleton 'app'
  geminiApiKey: string;
  geminiModel: string;
  shutdownTime: string; // default "22:00"
  theme: AppTheme;
  language: Language;
  pomodoroWork: number; // default 25
  pomodoroBreak: number; // default 5
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  shutdownTime: '22:00',
  theme: 'dark',
  language: 'en',
  pomodoroWork: 25,
  pomodoroBreak: 5,
};

export const DEFAULT_CATEGORIES: Omit<CategoryItem, 'id'>[] = [
  { nameEn: 'Work', nameAr: 'شغل', color: '#3B82F6', icon: 'briefcase' },
  { nameEn: 'Study', nameAr: 'مذاكرة', color: '#10B981', icon: 'book-open' },
  { nameEn: 'Gym', nameAr: 'جيم', color: '#F59E0B', icon: 'dumbbell' },
  { nameEn: 'Personal', nameAr: 'شخصي', color: '#8B5CF6', icon: 'user' },
];

class DailyFlowDatabase extends Dexie {
  tasks!: Table<TaskItem, number>;
  categories!: Table<CategoryItem, number>;
  habits!: Table<HabitItem, number>;
  habitLogs!: Table<HabitLogItem, number>;
  dayTemplates!: Table<DayTemplateItem, number>;
  dailyReviews!: Table<DailyReviewItem, number>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('DailyFlowDB');
    this.version(1).stores({
      tasks: '++id, title, date, startTime, endTime, priority, categoryId, status, focusMinutes, isInbox, createdAt',
      categories: '++id, nameEn, nameAr, color, icon',
      habits: '++id, title, frequency, currentStreak, bestStreak, categoryId',
      habitLogs: '++id, [habitId+date], habitId, date, completed',
      dayTemplates: '++id, name, description',
      dailyReviews: '++id, &date, completionRate, mood, note, rolledOverCount',
      settings: 'id, geminiApiKey, geminiModel, shutdownTime, theme, language, pomodoroWork, pomodoroBreak',
    });
  }
}

export const db = new DailyFlowDatabase();

let seedPromise: Promise<void> | null = null;

export function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      await db.transaction('rw', db.categories, db.settings, async () => {
        const existingSettings = await db.settings.get('app');
        if (!existingSettings) {
          await db.settings.put(DEFAULT_SETTINGS);
        }
        const catCount = await db.categories.count();
        if (catCount === 0) {
          await db.categories.bulkAdd(DEFAULT_CATEGORIES);
        }
      });

      if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
        try {
          await navigator.storage.persist();
        } catch {
          // Non-fatal if browser denies persistent storage
        }
      }
    })();
  }
  return seedPromise;
}

export async function recalculateHabitStreak(habitId: number): Promise<void> {
  const habit = await db.habits.get(habitId);
  if (!habit) return;

  const logs = await db.habitLogs.where('habitId').equals(habitId).toArray();
  const completedDates = new Set(logs.filter((l) => l.completed).map((l) => l.date));

  const today = getLocalDateStr();

  // Calculate current streak walking backwards from today
  let currentStreak = 0;
  let cursor = today;

  // If today is scheduled and not completed yet, allow streak to count up to yesterday
  const todayScheduled = isHabitScheduledOn(habit.frequency, today, habit.customDays);
  if (todayScheduled && !completedDates.has(today)) {
    cursor = addDays(today, -1);
  }

  for (let i = 0; i < 366; i++) {
    const scheduled = isHabitScheduledOn(habit.frequency, cursor, habit.customDays);
    if (!scheduled) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (completedDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  // Calculate best historical streak across sorted completed dates
  const sortedDates = Array.from(completedDates).sort();
  let bestStreak = Math.max(habit.bestStreak || 0, currentStreak);
  if (sortedDates.length > 0) {
    let run = 0;
    let prevDate: string | null = null;
    for (const d of sortedDates) {
      if (!prevDate) {
        run = 1;
      } else {
        // Check if any scheduled day was missed strictly between prevDate and d
        let missed = false;
        let check = addDays(prevDate, 1);
        while (check < d) {
          if (isHabitScheduledOn(habit.frequency, check, habit.customDays)) {
            missed = true;
            break;
          }
          check = addDays(check, 1);
        }
        run = missed ? 1 : run + 1;
      }
      if (run > bestStreak) bestStreak = run;
      prevDate = d;
    }
  }

  await db.habits.update(habitId, { currentStreak, bestStreak });
}

export async function toggleHabitForDate(habitId: number, dateStr: string): Promise<boolean> {
  const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, dateStr]).first();
  let nextCompleted = true;
  if (existing && existing.id !== undefined) {
    nextCompleted = !existing.completed;
    await db.habitLogs.update(existing.id, { completed: nextCompleted });
  } else {
    await db.habitLogs.add({ habitId, date: dateStr, completed: true });
  }
  await recalculateHabitStreak(habitId);
  return nextCompleted;
}

export async function updateSettings(partial: Partial<Omit<AppSettings, 'id'>>): Promise<void> {
  const current = (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
  await db.settings.put({ ...current, ...partial, id: 'app' });
}
