import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  db,
  updateSettings,
  type AppSettings,
  type CategoryItem,
} from '../db/database';
import type { TranslationKey } from '../i18n/translations';
import { exportBackupJson, importBackupJson } from '../services/backup';
import { testGeminiConnection } from '../services/gemini';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';

interface SettingsModalProps {
  settings: AppSettings;
  categories: CategoryItem[];
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const PRESET_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#EF4444',
  '#06B6D4',
  '#84CC16',
];

export function SettingsModal({
  settings,
  categories,
  t,
  onClose,
  onToast,
}: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(settings.geminiModel || 'gemini-2.5-flash');
  const [shutdownTime, setShutdownTime] = useState(settings.shutdownTime || '22:00');
  const [pomodoroWork, setPomodoroWork] = useState(settings.pomodoroWork || 25);
  const [pomodoroBreak, setPomodoroBreak] = useState(settings.pomodoroBreak || 5);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);

  // Category editor state
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameAr, setCatNameAr] = useState('');
  const [catColor, setCatColor] = useState('#3B82F6');
  const [catIcon, setCatIcon] = useState<string>('tag');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveAiAndPrefs = async () => {
    await updateSettings({
      geminiApiKey: apiKey.trim(),
      geminiModel: model.trim() || 'gemini-2.5-flash',
      shutdownTime: shutdownTime || '22:00',
      pomodoroWork: Math.max(1, Math.min(180, Number(pomodoroWork) || 25)),
      pomodoroBreak: Math.max(1, Math.min(60, Number(pomodoroBreak) || 5)),
    });
    onToast(t('save'));
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    await updateSettings({
      geminiApiKey: apiKey.trim(),
      geminiModel: model.trim() || 'gemini-2.5-flash',
    });
    const res = await testGeminiConnection(apiKey, model);
    setTestResult(res);
    setTesting(false);
  };

  const handleStartEditCategory = (cat: CategoryItem) => {
    setEditingCatId(cat.id ?? null);
    setCatNameEn(cat.nameEn);
    setCatNameAr(cat.nameAr);
    setCatColor(cat.color);
    setCatIcon(cat.icon);
  };

  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatNameEn('');
    setCatNameAr('');
    setCatColor('#3B82F6');
    setCatIcon('tag');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameEn.trim() && !catNameAr.trim()) return;
    const payload = {
      nameEn: catNameEn.trim() || catNameAr.trim(),
      nameAr: catNameAr.trim() || catNameEn.trim(),
      color: catColor,
      icon: catIcon,
    };
    if (editingCatId !== null) {
      await db.categories.update(editingCatId, payload);
    } else {
      await db.categories.add(payload);
    }
    resetCategoryForm();
  };

  const handleDeleteCategory = async (catId: number) => {
    await db.transaction('rw', db.categories, db.tasks, db.habits, async () => {
      await db.tasks.where('categoryId').equals(catId).modify({ categoryId: null });
      await db.habits.where('categoryId').equals(catId).modify({ categoryId: null });
      await db.categories.delete(catId);
    });
    if (editingCatId === catId) resetCategoryForm();
  };

  const handleExport = async () => {
    await exportBackupJson();
    onToast(t('exportSuccessToast'));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(t('importConfirmMsg'))) return;

    try {
      const text = await file.text();
      await importBackupJson(text);
      onToast(t('importSuccessToast'));
      onClose();
    } catch (err) {
      onToast(
        t('importErrorToast', {
          error: err instanceof Error ? err.message : 'Unknown error',
        })
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('settingsTitle')}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-surface-900 sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('settingsTitle')}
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

        <div className="flex-1 space-y-6 overflow-y-auto p-5 pb-safe">
          {/* Preferences */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('settingsPrefsSection')}
            </h3>

            {/* Language & Theme quick toggles */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850">
                <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('settingsLanguageLabel')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'en' })}
                    className={`min-h-[40px] rounded-xl text-xs font-bold ${
                      settings.language === 'en'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-600 dark:bg-surface-900 dark:text-slate-300'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ language: 'ar' })}
                    className={`min-h-[40px] rounded-xl text-xs font-bold ${
                      settings.language === 'ar'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-600 dark:bg-surface-900 dark:text-slate-300'
                    }`}
                  >
                    عربي
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-850">
                <span className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('settingsThemeLabel')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'dark' })}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl text-xs font-bold ${
                      settings.theme === 'dark'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-600 dark:bg-surface-900 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('themeDark')}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'light' })}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl text-xs font-bold ${
                      settings.theme === 'light'
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-600 dark:bg-surface-900 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('themeLight')}
                  </button>
                </div>
              </div>
            </div>

            {/* Shutdown & Pomodoro durations */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {t('settingsShutdownTimeLabel')}
                </label>
                <input
                  type="time"
                  value={shutdownTime}
                  onChange={(e) => setShutdownTime(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {t('settingsPomodoroWorkLabel')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={pomodoroWork}
                  onChange={(e) => setPomodoroWork(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {t('settingsPomodoroBreakLabel')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={pomodoroBreak}
                  onChange={(e) => setPomodoroBreak(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
              </div>
            </div>
          </section>

          {/* Gemini AI Configuration */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-blue-500" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('settingsAiSection')}
              </h3>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('settingsApiKeyLabel')}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={t('settingsApiKeyPlaceholder')}
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pe-12 ps-3.5 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label="Toggle visibility"
                  className="absolute end-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('settingsModelLabel')}
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gemini-2.5-flash"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-surface-850 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveAiAndPrefs}
                className="min-h-[44px] flex-1 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-500"
              >
                {t('save')}
              </button>
              <button
                type="button"
                disabled={testing || !apiKey.trim()}
                onClick={handleTestConnection}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200"
              >
                {testing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {testing ? t('settingsTesting') : t('settingsTestConnection')}
              </button>
            </div>

            {testResult && (
              <div
                className={`flex items-center gap-2 rounded-xl p-3 text-xs font-semibold ${
                  testResult.ok
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {testResult.ok
                    ? t('settingsConnectionOk')
                    : t('settingsConnectionFail', { error: testResult.error ?? 'Error' })}
                </span>
              </div>
            )}
          </section>

          {/* Category Manager */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('settingsCategoriesSection')}
            </h3>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-surface-850"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${cat.color}25`, color: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {cat.nameEn} / {cat.nameAr}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStartEditCategory(cat)}
                      aria-label={t('edit')}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-surface-700"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => cat.id !== undefined && handleDeleteCategory(cat.id)}
                      aria-label={t('delete')}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add / Edit Category Form */}
            <form
              onSubmit={handleSaveCategory}
              className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-surface-850"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  placeholder={t('categoryNameEn')}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                />
                <input
                  type="text"
                  value={catNameAr}
                  onChange={(e) => setCatNameAr(e.target.value)}
                  placeholder={t('categoryNameAr')}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatColor(c)}
                    aria-label={c}
                    className={`h-7 w-7 rounded-full transition-transform ${
                      catColor === c ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  aria-label={t('categoryColor')}
                  className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_ICON_OPTIONS.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setCatIcon(iconName)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                      catIcon === iconName
                        ? 'border-blue-500 bg-blue-500/15 text-blue-500'
                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-400'
                    }`}
                  >
                    <CategoryIcon name={iconName} className="h-4 w-4" />
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                {editingCatId !== null && (
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="min-h-[40px] rounded-xl bg-slate-200 px-3 text-xs font-semibold text-slate-700 dark:bg-surface-700 dark:text-slate-200"
                  >
                    {t('cancel')}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!catNameEn.trim() && !catNameAr.trim()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {editingCatId !== null ? t('save') : t('addCategoryBtn')}
                </button>
              </div>
            </form>
          </section>

          {/* Data Portability (Export / Import JSON) */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('settingsDataSection')}
            </h3>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-100"
              >
                <Download className="h-4 w-4 text-blue-500" aria-hidden="true" />
                {t('exportBackupBtn')}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-100"
              >
                <Upload className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                {t('importBackupBtn')}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
