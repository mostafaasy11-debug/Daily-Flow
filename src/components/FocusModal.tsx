import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { db, type AppSettings, type TaskItem } from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import { getDurationMinutes } from '../utils/date';
import { playCompletionChime } from '../utils/sound';

interface FocusModalProps {
  task: TaskItem;
  settings: AppSettings;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
}

type FocusPhase = 'work' | 'break';

export function FocusModal({ task, settings, t, onClose }: FocusModalProps) {
  const scheduledDuration = getDurationMinutes(task.startTime, task.endTime);
  const defaultWorkMins = Math.max(1, settings.pomodoroWork || 25);
  const defaultBreakMins = Math.max(1, settings.pomodoroBreak || 5);

  const [phase, setPhase] = useState<FocusPhase>('work');
  const [workMins, setWorkMins] = useState<number>(defaultWorkMins);
  const [remainingSec, setRemainingSec] = useState<number>(defaultWorkMins * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [completedBanner, setCompletedBanner] = useState<boolean>(false);
  const [loggedMinutes, setLoggedMinutes] = useState<number>(task.focusMinutes || 0);

  // Wall-clock tracking prevents mobile background tab drift
  const endTimestampRef = useRef<number | null>(null);
  const sessionStartRemainingRef = useRef<number>(defaultWorkMins * 60);
  const accumulatedWorkSecRef = useRef<number>(0);

  const totalSec = (phase === 'work' ? workMins : defaultBreakMins) * 60;

  const commitElapsedWorkMinutes = async () => {
    if (task.id === undefined) return;
    const minsToAdd = Math.floor(accumulatedWorkSecRef.current / 60);
    if (minsToAdd <= 0) return;
    accumulatedWorkSecRef.current -= minsToAdd * 60;
    const fresh = await db.tasks.get(task.id);
    const updated = (fresh?.focusMinutes ?? loggedMinutes) + minsToAdd;
    await db.tasks.update(task.id, { focusMinutes: updated });
    setLoggedMinutes(updated);
  };

  useEffect(() => {
    if (!running) {
      endTimestampRef.current = null;
      return;
    }

    endTimestampRef.current = Date.now() + remainingSec * 1000;
    sessionStartRemainingRef.current = remainingSec;

    const id = window.setInterval(() => {
      if (!endTimestampRef.current) return;
      const diffSec = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      const elapsedThisRun = sessionStartRemainingRef.current - diffSec;
      if (phase === 'work' && elapsedThisRun > 0) {
        accumulatedWorkSecRef.current += elapsedThisRun;
        sessionStartRemainingRef.current = diffSec;
      }

      setRemainingSec(diffSec);

      if (diffSec <= 0) {
        window.clearInterval(id);
        setRunning(false);
        endTimestampRef.current = null;
        playCompletionChime();
        setCompletedBanner(true);
        if (phase === 'work') {
          void commitElapsedWorkMinutes();
        }
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [running, phase]);

  const switchPhase = async (nextPhase: FocusPhase, customWorkMins?: number) => {
    setRunning(false);
    setCompletedBanner(false);
    await commitElapsedWorkMinutes();
    const nextWork = customWorkMins ?? workMins;
    if (customWorkMins !== undefined) setWorkMins(customWorkMins);
    setPhase(nextPhase);
    const nextTotal = (nextPhase === 'work' ? nextWork : defaultBreakMins) * 60;
    setRemainingSec(nextTotal);
    sessionStartRemainingRef.current = nextTotal;
  };

  const handleReset = async () => {
    setRunning(false);
    setCompletedBanner(false);
    await commitElapsedWorkMinutes();
    setRemainingSec(totalSec);
    sessionStartRemainingRef.current = totalSec;
  };

  const handleClose = async () => {
    setRunning(false);
    await commitElapsedWorkMinutes();
    onClose();
  };

  const handleMarkDone = async () => {
    setRunning(false);
    await commitElapsedWorkMinutes();
    if (task.id !== undefined) {
      await db.tasks.update(task.id, { status: 'done' });
    }
    onClose();
  };

  const minsDisplay = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secsDisplay = String(remainingSec % 60).padStart(2, '0');
  const progress = totalSec > 0 ? Math.min(1, Math.max(0, (totalSec - remainingSec) / totalSec)) : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('focusModeTitle')}
    >
      <div className="relative flex w-full max-w-md flex-col items-center rounded-3xl border border-slate-800 bg-surface-900 p-6 text-slate-100 shadow-2xl">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t('close')}
          className="absolute end-4 top-4 flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-surface-800 hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-400">
          <Timer className="h-3.5 w-3.5" aria-hidden="true" />
          {phase === 'work' ? t('focusPhaseWork') : t('focusPhaseBreak')}
        </div>

        <h2 className="mt-2 line-clamp-2 max-w-[80%] text-center text-lg font-bold text-white">
          {task.title}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          {t('focusLoggedMinutes', { mins: loggedMinutes })}
        </p>

        {/* Phase / Duration Switcher */}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => switchPhase('work', defaultWorkMins)}
            className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors ${
              phase === 'work' && workMins === defaultWorkMins
                ? 'bg-blue-600 text-white'
                : 'bg-surface-800 text-slate-300 hover:bg-surface-700'
            }`}
          >
            {t('focusUsePomodoro', { mins: defaultWorkMins })}
          </button>

          {scheduledDuration && scheduledDuration !== defaultWorkMins && (
            <button
              type="button"
              onClick={() => switchPhase('work', scheduledDuration)}
              className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors ${
                phase === 'work' && workMins === scheduledDuration
                  ? 'bg-blue-600 text-white'
                  : 'bg-surface-800 text-slate-300 hover:bg-surface-700'
              }`}
            >
              {t('focusUseTaskDuration', { mins: scheduledDuration })}
            </button>
          )}

          <button
            type="button"
            onClick={() => switchPhase('break')}
            className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition-colors ${
              phase === 'break'
                ? 'bg-emerald-600 text-white'
                : 'bg-surface-800 text-slate-300 hover:bg-surface-700'
            }`}
          >
            {t('focusPhaseBreak')} ({defaultBreakMins}m)
          </button>
        </div>

        {/* Circular Timer Ring */}
        <div className="relative my-7 flex items-center justify-center">
          <svg className="h-60 w-60 -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="12"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={phase === 'work' ? '#3B82F6' : '#10B981'}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
              className="transition-all duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-5xl font-extrabold tracking-tight text-white tabular-nums">
              {minsDisplay}:{secsDisplay}
            </span>
          </div>
        </div>

        {completedBanner && (
          <div className="mb-4 w-full rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-center text-xs font-semibold text-emerald-300">
            {t('focusCompletedBanner')}
          </div>
        )}

        {/* Controls */}
        <div className="flex w-full items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            aria-label={t('focusReset')}
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-800 text-slate-300 transition-colors hover:bg-surface-700 hover:text-white"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setCompletedBanner(false);
              setRunning((r) => !r);
            }}
            className="inline-flex h-12 min-w-[140px] items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 text-sm font-bold text-white shadow-glow transition-colors hover:bg-blue-500"
          >
            {running ? (
              <>
                <Pause className="h-5 w-5" aria-hidden="true" />
                {t('focusPause')}
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                {t('focusStart')}
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleMarkDone}
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {t('focusMarkDone')}
        </button>
      </div>
    </div>
  );
}
