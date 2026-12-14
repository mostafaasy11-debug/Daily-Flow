import type { CategoryItem, TaskPriority } from '../db/database';
import { addDays, getLocalDateStr, isValidDateStr, isValidTimeStr } from '../utils/date';

export interface AiExtractedTask {
  title: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  categoryName: string;
  categoryId: number | null;
  priority: TaskPriority;
  isInbox: boolean;
}

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording'));
    reader.readAsDataURL(blob);
  });
}

function resolveCategoryId(categoryName: string, categories: CategoryItem[]): number | null {
  if (!categoryName) return null;
  const norm = categoryName.trim().toLowerCase();
  const exact = categories.find(
    (c) => c.nameEn.toLowerCase() === norm || c.nameAr.toLowerCase() === norm
  );
  if (exact?.id !== undefined) return exact.id;

  const partial = categories.find(
    (c) =>
      norm.includes(c.nameEn.toLowerCase()) ||
      norm.includes(c.nameAr.toLowerCase()) ||
      c.nameEn.toLowerCase().includes(norm) ||
      c.nameAr.toLowerCase().includes(norm)
  );
  return partial?.id ?? null;
}

function normalizePriority(value: unknown): TaskPriority {
  if (value === 'top3' || value === 'high' || value === 'normal') return value;
  return 'normal';
}

function buildSystemPrompt(categories: CategoryItem[]): string {
  const today = getLocalDateStr();
  const tomorrow = addDays(today, 1);
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(new Date());
  const categoryList = categories.map((c) => `"${c.nameEn}" (${c.nameAr})`).join(', ');

  return `You are an expert bilingual task extraction engine for a daily organizer app.
You fluently understand Egyptian Arabic (عامية مصرية), Modern Standard Arabic, English, and mixed Arabizi/English-Arabic speech or text.

Reference Context:
- Today's exact local date: ${today} (${weekday})
- Tomorrow's exact date: ${tomorrow}
- Existing user categories: ${categoryList || '"Work", "Study", "Gym", "Personal"'}

Instructions:
1. Extract every distinct actionable task from the user's text or voice audio.
2. Resolve relative dates accurately ("النهاردة"/"today" -> "${today}", "بكرة"/"tomorrow" -> "${tomorrow}", "بعد بكرة" -> "${addDays(today, 2)}", specific weekdays -> next occurrence).
3. Resolve 24-hour times in "HH:mm" format (e.g., "الساعة 6 المغرب" or "6pm" -> "18:00", "9 الصبح" -> "09:00"). If no end time is stated but a start time is stated, set "endTime" to null.
4. Keep each task "title" concise and in the same primary language the user spoke/wrote.
5. Pick the closest "categoryName" from the existing user categories (return the English name if it matches, or "" if none fit).
6. Infer "priority": use "top3" only if explicitly marked top/most important/مهم جداً/أساسي, "high" if urgent/مهم/ضروري, otherwise "normal".
7. Set "isInbox": true ONLY when the item is a vague note/reminder with no clear date or time (e.g. "buy coffee sometime"). Otherwise "isInbox": false and populate "date" with "${today}" or the resolved date.

Return STRICT JSON ONLY — a JSON array with objects matching:
[
  {
    "title": "string",
    "date": "YYYY-MM-DD",
    "startTime": "HH:mm" | null,
    "endTime": "HH:mm" | null,
    "categoryName": "string",
    "priority": "top3" | "high" | "normal",
    "isInbox": boolean
  }
]`;
}

export async function extractTasksWithGemini(params: {
  apiKey: string;
  model: string;
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  categories: CategoryItem[];
}): Promise<AiExtractedTask[]> {
  const { apiKey, model, text, audioBase64, audioMimeType, categories } = params;
  const cleanKey = apiKey.trim();
  const cleanModel = (model || 'gemini-2.5-flash').trim();

  if (!cleanKey) {
    throw new Error('Missing Gemini API key');
  }

  const parts: Array<Record<string, unknown>> = [];
  if (audioBase64 && audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: audioMimeType.split(';')[0],
        data: audioBase64,
      },
    });
  }
  const userText = text.trim();
  if (userText) {
    parts.push({ text: userText });
  } else if (audioBase64) {
    parts.push({ text: 'Listen to this audio carefully and extract all tasks as JSON.' });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(categories) }],
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    let errDetail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) errDetail = errBody.error.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(errDetail);
  }

  const data = await res.json();
  const rawText: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? '')
      .join('') ?? '';

  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    throw new Error('Gemini returned malformed JSON. Please try again.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Expected a JSON array of tasks from Gemini.');
  }

  const today = getLocalDateStr();
  const results: AiExtractedTask[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!title) continue;

    const isInbox = Boolean(obj.isInbox);
    const date = isInbox
      ? ''
      : isValidDateStr(obj.date)
      ? obj.date
      : today;
    const startTime = isValidTimeStr(obj.startTime) ? obj.startTime : null;
    const endTime = isValidTimeStr(obj.endTime) ? obj.endTime : null;
    const categoryName = typeof obj.categoryName === 'string' ? obj.categoryName.trim() : '';
    const categoryId = resolveCategoryId(categoryName, categories);
    const priority = normalizePriority(obj.priority);

    results.push({
      title,
      date,
      startTime,
      endTime,
      categoryName,
      categoryId,
      priority,
      isInbox,
    });
  }

  return results;
}

export async function testGeminiConnection(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanKey = apiKey.trim();
  const cleanModel = (model || 'gemini-2.5-flash').trim();
  if (!cleanKey) return { ok: false, error: 'API key is empty' };

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cleanModel
    )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { maxOutputTokens: 8 },
      }),
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.error?.message) msg = body.error.message;
      } catch {
        // ignore
      }
      return { ok: false, error: msg };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
