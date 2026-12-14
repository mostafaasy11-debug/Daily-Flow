import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Inbox,
  Loader2,
  Mic,
  Settings,
  Sparkles,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  type AppSettings,
  type CategoryItem,
  type TaskItem,
  type TaskPriority,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import {
  blobToBase64,
  extractTasksWithGemini,
  getSupportedAudioMimeType,
  type AiExtractedTask,
} from '../services/gemini';
import { getLocalDateStr } from '../utils/date';

interface QuickCaptureModalProps {
  editingTask: TaskItem | null;
  defaultDate?: string;
  categories: CategoryItem[];
  settings: AppSettings;
  isOnline: boolean;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function QuickCaptureModal({
  editingTask,
  defaultDate,
  categories,
  settings,
  isOnline,
  t,
  onClose,
  onOpenSettings,
}: QuickCaptureModalProps) {
  const today = getLocalDateStr();
  const isEditing = Boolean(editingTask);

  const [tab, setTab] = useState<'manual' | 'ai'>('manual');

  // Manual form state
  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [date, setDate] = useState(editingTask?.date || defaultDate || today);
  const [startTime, setStartTime] = useState(editingTask?.startTime ?? '');
  const [endTime, setEndTime] = useState(editingTask?.endTime ?? '');
  const [categoryId, setCategoryId] = useState<string>(
    editingTask?.categoryId ? String(editingTask.categoryId) : ''
  );
  const [priority, setPriority] = useState<TaskPriority>(editingTask?.priority ?? 'normal');
  const [isInbox, setIsInbox] = useState<boolean>(editingTask?.isInbox ?? false);
  const [saving, setSaving] = useState(false);

  // AI Smart Capture state
  const [aiText, setAiText] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioClip, setAudioClip] = useState<{ blob: Blob; mimeType: string; seconds: number } | null>(
    null
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [extractedTasks, setExtractedTasks] = useState<AiExtractedTask[] | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const canUseAi = isOnline && Boolean(settings.geminiApiKey.trim());

  const stopRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopRecordingResources();
    };
  }, []);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const payload = {
        title: trimmed,
        date: isInbox ? '' : date || today,
        startTime: isInbox || !startTime ? null : startTime,
        endTime: isInbox || !endTime ? null : endTime,
        categoryId: categoryId ? Number(categoryId) : null,
        priority,
        isInbox,
      };
      if (editingTask?.id !== undefined) {
        await db.tasks.update(editingTask.id, payload);
      } else {
        await db.tasks.add({
          ...payload,
          status: 'todo',
          focusMinutes: 0,
          createdAt: new Date().toISOString(),
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async () => {
    if (editingTask?.id === undefined || saving) return;
    setSaving(true);
    try {
      await db.tasks.delete(editingTask.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const startVoiceRecording = async () => {
    setAiError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAiError(t('aiMicError'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      let elapsed = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stopRecordingResources();
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          setAudioClip({ blob, mimeType: finalMime, seconds: Math.max(1, elapsed) });
        }
        setRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordingSeconds(elapsed);
      }, 1000);
    } catch {
      stopRecordingResources();
      setAiError(t('aiMicError'));
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAnalyzeWithAi = async () => {
    if ((!aiText.trim() && !audioClip) || aiLoading) return;
    setAiError(null);
    setAiLoading(true);
    try {
      let audioBase64: string | undefined;
      let audioMimeType: string | undefined;
      if (audioClip) {
        audioBase64 = await blobToBase64(audioClip.blob);
        audioMimeType = audioClip.mimeType;
      }

      const items = await extractTasksWithGemini({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel || 'gemini-2.5-flash',
        text: aiText,
        audioBase64,
        audioMimeType,
        categories,
      });

      if (items.length === 0) {
        setAiError(t('aiNoTasksExtracted'));
      } else {
        setExtractedTasks(items);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI extraction failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveRawToInbox = async () => {
    const trimmed = aiText.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await db.tasks.add({
        title: trimmed,
        date: '',
        startTime: null,
        endTime: null,
        priority: 'normal',
        categoryId: null,
        status: 'todo',
        focusMinutes: 0,
        isInbox: true,
        createdAt: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const updateExtracted = (idx: number, patch: Partial<AiExtractedTask>) => {
    setExtractedTasks((prev) =>
      prev ? prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)) : prev
    );
  };

  const removeExtracted = (idx: number) => {
    setExtractedTasks((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleConfirmAllExtracted = async () => {
    if (!extractedTasks || extractedTasks.length === 0 || saving) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const valid = extractedTasks.filter((item) => item.title.trim().length > 0);
      await db.tasks.bulkAdd(
        valid.map((item) => ({
          title: item.title.trim(),
          date: item.isInbox ? '' : item.date || today,
          startTime: item.isInbox ? null : item.startTime,
          endTime: item.isInbox ? null : item.endTime,
          categoryId: item.categoryId,
          priority: item.priority,
          status: 'todo' as const,
          focusMinutes: 0,
          isInbox: item.isInbox,
          createdAt: nowIso,
        }))
      );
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
      aria-label={t('quickCaptureTitle')}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {extractedTasks
              ? t('aiPreviewTitle')
              : isEditing
              ? t('updateTaskBtn')
              : t('quickCaptureTitle')}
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

        {/* Mode Tabs (hidden when editing existing task or reviewing extracted cards) */}
        {!isEditing && !extractedTasks && (
          <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5 dark:border-slate-800 dark:bg-surface-950/60">
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors ${
                tab === 'manual'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-surface-800 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t('tabManual')}
            </button>
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                tab === 'ai'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t('tabAiSmart')}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* AI Preview & Edit Step */}
          {extractedTasks ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('aiPreviewSubtitle')}
              </p>

              {extractedTasks.map((item, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-surface-850"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateExtracted(idx, { title: e.target.value })}
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => removeExtracted(idx)}
                      aria-label={t('delete')}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={item.categoryId ? String(item.categoryId) : ''}
                      onChange={(e) =>
                        updateExtracted(idx, {
                          categoryId: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    >
                      <option value="">{t('categoryLabel')}: {t('none')}</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={item.priority}
                      onChange={(e) =>
                        updateExtracted(idx, { priority: e.target.value as TaskPriority })
                      }
                      className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                    >
                      <option value="top3">{t('priorityTop3')}</option>
                      <option value="high">{t('priorityHigh')}</option>
                      <option value="normal">{t('priorityNormal')}</option>
                    </select>
                  </div>

                  <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={item.isInbox}
                      onChange={(e) =>
                        updateExtracted(idx, {
                          isInbox: e.target.checked,
                          date: e.target.checked ? '' : item.date || today,
                        })
                      }
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    {t('saveToInboxLabel')}
                  </label>

                  {!item.isInbox && (
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="date"
                        value={item.date || today}
                        onChange={(e) => updateExtracted(idx, { date: e.target.value })}
                        className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                      />
                      <input
                        type="time"
                        value={item.startTime ?? ''}
                        onChange={(e) =>
                          updateExtracted(idx, { startTime: e.target.value || null })
                        }
                        className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                      />
                      <input
                        type="time"
                        value={item.endTime ?? ''}
                        onChange={(e) =>
                          updateExtracted(idx, { endTime: e.target.value || null })
                        }
                        className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : tab === 'manual' ? (
            /* Manual Capture Form */
            <form id="manual-task-form" onSubmit={handleManualSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('taskTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('taskTitlePlaceholder')}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>

              {/* Save to Inbox Toggle */}
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 dark:border-slate-800 dark:bg-surface-850">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Inbox className="h-4 w-4 text-purple-500" aria-hidden="true" />
                  {t('saveToInboxLabel')}
                </span>
                <input
                  type="checkbox"
                  checked={isInbox}
                  onChange={(e) => setIsInbox(e.target.checked)}
                  className="h-5 w-5 rounded accent-purple-600"
                />
              </label>

              {!isInbox && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {t('dateLabel')}
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('startTimeLabel')} ({t('optional')})
                      </label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('endTimeLabel')} ({t('optional')})
                      </label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('categoryLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryId('')}
                    className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      categoryId === ''
                        ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                        : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {t('none')}
                  </button>
                  {categories.map((cat) => {
                    const selected = categoryId === String(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(String(cat.id))}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors"
                        style={
                          selected
                            ? {
                                borderColor: cat.color,
                                backgroundColor: `${cat.color}20`,
                                color: cat.color,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {settings.language === 'ar' ? cat.nameAr : cat.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('priorityLabel')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['top3', t('priorityTop3'), 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'],
                      ['high', t('priorityHigh'), 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'],
                      ['normal', t('priorityNormal'), 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400'],
                    ] as const
                  ).map(([val, label, activeCls]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPriority(val)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                        priority === val
                          ? activeCls
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-300'
                      }`}
                    >
                      {val === 'top3' && <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          ) : (
            /* AI Smart Capture Tab */
            <div className="space-y-4">
              {!canUseAi && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-800 dark:text-amber-200">
                  <div className="flex items-start gap-2.5 text-xs">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="space-y-2">
                      <p>{t('aiOfflineNotice')}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSettings();
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 text-xs font-bold hover:bg-amber-500/30"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('aiOpenSettings')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Voice Recorder Control */}
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-surface-850">
                <button
                  type="button"
                  disabled={!canUseAi && !recording}
                  onClick={recording ? stopVoiceRecording : startVoiceRecording}
                  className={`inline-flex min-h-[52px] items-center gap-2.5 rounded-2xl px-6 text-sm font-bold text-white transition-all disabled:opacity-40 ${
                    recording
                      ? 'animate-pulse bg-rose-600 hover:bg-rose-500'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow hover:from-blue-500 hover:to-indigo-500'
                  }`}
                >
                  {recording ? (
                    <>
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                      {t('aiVoiceStop')} ({String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                      {String(recordingSeconds % 60).padStart(2, '0')})
                    </>
                  ) : (
                    <>
                      <Mic className="h-5 w-5" aria-hidden="true" />
                      {t('aiVoiceRecord')}
                    </>
                  )}
                </button>

                {recording && (
                  <p className="text-xs font-semibold text-rose-500">{t('aiRecordingStatus')}</p>
                )}

                {audioClip && !recording && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t('aiVoiceReady', { seconds: audioClip.seconds })}</span>
                    <button
                      type="button"
                      onClick={() => setAudioClip(null)}
                      className="ms-2 underline opacity-80 hover:opacity-100"
                    >
                      {t('aiClearAudio')}
                    </button>
                  </div>
                )}
              </div>

              {/* Free Text Input */}
              <textarea
                rows={4}
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
                placeholder={t('aiInputPlaceholder')}
                className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-surface-850 dark:text-white"
              />

              {aiError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-medium text-rose-600 dark:text-rose-300">
                  {aiError}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-4 pb-safe dark:border-slate-800">
          {extractedTasks ? (
            <>
              <button
                type="button"
                onClick={() => setExtractedTasks(null)}
                className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200"
              >
                {t('back')}
              </button>
              <button
                type="button"
                disabled={saving || extractedTasks.length === 0}
                onClick={handleConfirmAllExtracted}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                {t('aiConfirmAll', { count: extractedTasks.length })}
              </button>
            </>
          ) : tab === 'manual' ? (
            <>
              {isEditing ? (
                <button
                  type="button"
                  onClick={handleDeleteTask}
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
                  form="manual-task-form"
                  disabled={saving || !title.trim()}
                  className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-40"
                >
                  {isEditing ? t('updateTaskBtn') : t('addTaskBtn')}
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
              {!canUseAi ? (
                <button
                  type="button"
                  disabled={!aiText.trim() || saving}
                  onClick={handleSaveRawToInbox}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 text-sm font-bold text-white hover:bg-purple-500 disabled:opacity-40"
                >
                  <Inbox className="h-4 w-4" aria-hidden="true" />
                  {t('aiSaveRawInbox')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={(!aiText.trim() && !audioClip) || aiLoading || recording}
                  onClick={handleAnalyzeWithAi}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 text-sm font-bold text-white hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t('aiAnalyzing')}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {t('aiAnalyzeBtn')}
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
