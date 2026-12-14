import {
  db,
  DEFAULT_SETTINGS,
  type AppSettings,
  type CategoryItem,
  type DailyReviewItem,
  type DayTemplateItem,
  type HabitItem,
  type HabitLogItem,
  type TaskItem,
} from '../db/database';
import { getLocalDateStr } from '../utils/date';

interface BackupPayload {
  version: number;
  app: string;
  exportedAt: string;
  data: {
    tasks: TaskItem[];
    categories: CategoryItem[];
    habits: HabitItem[];
    habitLogs: HabitLogItem[];
    dayTemplates: DayTemplateItem[];
    dailyReviews: DailyReviewItem[];
    settings: AppSettings[];
  };
}

export async function exportBackupJson(): Promise<void> {
  const snapshot = await db.transaction(
    'r',
    [
      db.tasks,
      db.categories,
      db.habits,
      db.habitLogs,
      db.dayTemplates,
      db.dailyReviews,
      db.settings,
    ],
    async () => ({
      tasks: await db.tasks.toArray(),
      categories: await db.categories.toArray(),
      habits: await db.habits.toArray(),
      habitLogs: await db.habitLogs.toArray(),
      dayTemplates: await db.dayTemplates.toArray(),
      dailyReviews: await db.dailyReviews.toArray(),
      settings: await db.settings.toArray(),
    })
  );

  const payload: BackupPayload = {
    version: 1,
    app: 'DailyFlow',
    exportedAt: new Date().toISOString(),
    data: snapshot,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dailyflow-backup-${getLocalDateStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const REQUIRED_STORES = [
  'tasks',
  'categories',
  'habits',
  'habitLogs',
  'dayTemplates',
  'dailyReviews',
  'settings',
] as const;

export async function importBackupJson(rawText: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Malformed JSON');
  }

  if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
    throw new Error('Missing data object');
  }

  const data = (parsed as { data: Record<string, unknown> }).data;
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid data structure');
  }

  for (const store of REQUIRED_STORES) {
    if (!Array.isArray(data[store])) {
      throw new Error(`Missing or invalid "${store}" array`);
    }
  }

  const typed = data as unknown as BackupPayload['data'];

  await db.transaction(
    'rw',
    [
      db.tasks,
      db.categories,
      db.habits,
      db.habitLogs,
      db.dayTemplates,
      db.dailyReviews,
      db.settings,
    ],
    async () => {
      await Promise.all([
        db.tasks.clear(),
        db.categories.clear(),
        db.habits.clear(),
        db.habitLogs.clear(),
        db.dayTemplates.clear(),
        db.dailyReviews.clear(),
        db.settings.clear(),
      ]);

      if (typed.categories.length > 0) await db.categories.bulkPut(typed.categories);
      if (typed.tasks.length > 0) await db.tasks.bulkPut(typed.tasks);
      if (typed.habits.length > 0) await db.habits.bulkPut(typed.habits);
      if (typed.habitLogs.length > 0) await db.habitLogs.bulkPut(typed.habitLogs);
      if (typed.dayTemplates.length > 0) await db.dayTemplates.bulkPut(typed.dayTemplates);
      if (typed.dailyReviews.length > 0) await db.dailyReviews.bulkPut(typed.dailyReviews);

      const importedSettings = typed.settings.find((s) => s.id === 'app') ?? typed.settings[0];
      await db.settings.put({ ...DEFAULT_SETTINGS, ...(importedSettings ?? {}), id: 'app' });
    }
  );
}
