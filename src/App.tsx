import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  Calendar as CalendarIcon,
  CheckSquare,
  Languages,
  Plus,
  Settings as SettingsIcon,
  Sun,
  WifiOff,
} from 'lucide-react';
import {
  db,
  DEFAULT_SETTINGS,
  ensureDatabaseSeeded,
  updateSettings,
  type HabitItem,
  type TaskItem,
} from './db/database';
import { createTranslator } from './i18n/translations';
import { addDays, formatDisplayDate, getLocalDateStr } from './utils/date';
import { TodayView } from './components/TodayView';
import { TasksTemplatesView } from './components/TasksTemplatesView';
import { CalendarView } from './components/CalendarView';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { FocusModal } from './components/FocusModal';
import { ShutdownWizardModal } from './components/ShutdownWizardModal';
import { HabitModal } from './components/HabitModal';
import { SettingsModal } from './components/SettingsModal';

const ProgressView = lazy(() => import('./components/ProgressView'));

type NavTab = 'today' | 'tasks' | 'calendar' | 'progress';

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [today, setToday] = useState<string>(() => getLocalDateStr());

  // Modals state
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureDefaultDate, setCaptureDefaultDate] = useState<string | undefined>(undefined);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [focusTask, setFocusTask] = useState<TaskItem | null>(null);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    ensureDatabaseSeeded().then(() => setReady(true));
  }, []);

  // Track online/offline & midnight local date rollover
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const midnightTimer = window.setInterval(() => {
      const current = getLocalDateStr();
      setToday((prev) => (prev !== current ? current : prev));
    }, 60_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(midnightTimer);
    };
  }, []);

  const settings = useLiveQuery(() => db.settings.get('app'), []) ?? DEFAULT_SETTINGS;
  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const templates = useLiveQuery(() => db.dayTemplates.toArray(), []) ?? [];
  const reviews = useLiveQuery(() => db.dailyReviews.toArray(), []) ?? [];

  // Immediately synchronize RTL/LTR, lang, dark/light theme, and mobile status-bar color
  useEffect(() => {
    const html = document.documentElement;
    html.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    html.lang = settings.language;

    if (settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', settings.theme === 'dark' ? '#0b1120' : '#f8fafc');
    }
  }, [settings.language, settings.theme]);

  const t = useMemo(() => createTranslator(settings.language), [settings.language]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const tomorrow = addDays(today, 1);
  const todayTasks = useMemo(
    () => tasks.filter((task) => !task.isInbox && task.date === today),
    [tasks, today]
  );
  const tomorrowTasks = useMemo(
    () => tasks.filter((task) => !task.isInbox && task.date === tomorrow),
    [tasks, tomorrow]
  );
  const todayHabitLogs = useMemo(
    () => habitLogs.filter((log) => log.date === today),
    [habitLogs, today]
  );
  const todayReview = useMemo(
    () => reviews.find((rev) => rev.date === today),
    [reviews, today]
  );

  const toggleLanguage = () => {
    void updateSettings({ language: settings.language === 'ar' ? 'en' : 'ar' });
  };

  const openQuickCapture = (presetDate?: string) => {
    setEditingTask(null);
    setCaptureDefaultDate(presetDate);
    setCaptureOpen(true);
  };

  const openEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setCaptureDefaultDate(undefined);
    setCaptureOpen(true);
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500 dark:bg-surface-950 dark:text-slate-400">
        {t('loading')}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-surface-950 dark:text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md pt-safe dark:border-slate-800/80 dark:bg-surface-950/85">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                {t('appName')}
              </h1>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  {t('offlineBadge')}
                </span>
              )}
            </div>
            <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              {formatDisplayDate(today, settings.language, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Prominent AR / EN Language Toggle */}
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('settingsLanguageLabel')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-100 dark:hover:bg-surface-800"
            >
              <Languages className="h-4 w-4 text-blue-500" aria-hidden="true" />
              <span>{settings.language === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t('settings')}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200 dark:hover:bg-surface-800"
            >
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pb-28 pt-4">
        {activeTab === 'today' && (
          <TodayView
            today={today}
            tasks={todayTasks}
            categories={categories}
            habits={habits}
            todayHabitLogs={todayHabitLogs}
            todayReview={todayReview}
            settings={settings}
            t={t}
            onStartFocus={(task) => setFocusTask(task)}
            onEditTask={openEditTask}
            onOpenShutdown={() => setShutdownOpen(true)}
            onOpenAddHabit={() => {
              setEditingHabit(null);
              setHabitModalOpen(true);
            }}
            onEditHabit={(habit) => {
              setEditingHabit(habit);
              setHabitModalOpen(true);
            }}
          />
        )}

        {activeTab === 'tasks' && (
          <TasksTemplatesView
            tasks={tasks}
            categories={categories}
            templates={templates}
            settings={settings}
            t={t}
            onEditTask={openEditTask}
            onStartFocus={(task) => setFocusTask(task)}
            onToast={showToast}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            tasks={tasks}
            categories={categories}
            settings={settings}
            t={t}
            onEditTask={openEditTask}
            onStartFocus={(task) => setFocusTask(task)}
            onAddTaskForDate={(dateStr) => openQuickCapture(dateStr)}
          />
        )}

        {activeTab === 'progress' && (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-surface-900">
                {t('loading')}
              </div>
            }
          >
            <ProgressView
              tasks={tasks}
              categories={categories}
              habits={habits}
              habitLogs={habitLogs}
              reviews={reviews}
              settings={settings}
              t={t}
            />
          </Suspense>
        )}
      </main>

      {/* Floating Action Button (+) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 mx-auto flex max-w-2xl justify-end px-4">
        <button
          type="button"
          onClick={() => openQuickCapture()}
          aria-label={t('quickCaptureTitle')}
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-glow transition-transform active:scale-95 hover:from-blue-500 hover:to-indigo-500"
        >
          <Plus className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
        </button>
      </div>

      {/* Fixed Bottom Navigation Bar (React state tabs — zero BrowserRouter 404s) */}
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe dark:border-slate-800/80 dark:bg-surface-950/95"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 px-2 pt-1.5">
          {(
            [
              { id: 'today', label: t('navToday'), icon: Sun },
              { id: 'tasks', label: t('navTasks'), icon: CheckSquare },
              { id: 'calendar', label: t('navCalendar'), icon: CalendarIcon },
              { id: 'progress', label: t('navProgress'), icon: BarChart3 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.75]'}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-bold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 top-20 z-50 mx-auto w-fit max-w-[90vw] rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
        >
          {toast}
        </div>
      )}

      {/* Modals */}
      {captureOpen && (
        <QuickCaptureModal
          editingTask={editingTask}
          defaultDate={captureDefaultDate}
          categories={categories}
          settings={settings}
          isOnline={isOnline}
          t={t}
          onClose={() => {
            setCaptureOpen(false);
            setEditingTask(null);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {focusTask && (
        <FocusModal
          task={focusTask}
          settings={settings}
          t={t}
          onClose={() => setFocusTask(null)}
        />
      )}

      {shutdownOpen && (
        <ShutdownWizardModal
          today={today}
          todayTasks={todayTasks}
          tomorrowTasks={tomorrowTasks}
          habits={habits}
          todayHabitLogs={todayHabitLogs}
          templates={templates}
          existingReview={todayReview}
          settings={settings}
          t={t}
          onClose={() => setShutdownOpen(false)}
          onSaved={(msg) => showToast(msg)}
        />
      )}

      {habitModalOpen && (
        <HabitModal
          habit={editingHabit}
          categories={categories}
          settings={settings}
          t={t}
          onClose={() => {
            setHabitModalOpen(false);
            setEditingHabit(null);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          categories={categories}
          t={t}
          onClose={() => setSettingsOpen(false)}
          onToast={showToast}
        />
      )}
    </div>
  );
}
