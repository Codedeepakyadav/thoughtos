// Free local-first multilingual detection, English translation, and idea/to-do structuring engine.
// Optionally supports user-supplied free-tier Gemini / Groq keys or local Ollama endpoint.
import type { AppSettings, CaptureNote, CategoryId, NoteKind, Priority, TodoItem } from '../types';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const TAMIL_RE = /[\u0B80-\u0BFF]/;
const TELUGU_RE = /[\u0C00-\u0C7F]/;
const BENGALI_RE = /[\u0980-\u09FF]/;
const GUJARATI_RE = /[\u0A80-\u0AFF]/;
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const MALAYALAM_RE = /[\u0D00-\u0D7F]/;
const GURMUKHI_RE = /[\u0A00-\u0A7F]/;
const ARABIC_RE = /[\u0600-\u06FF]/;
const JAPANESE_RE = /[\u3040-\u30FF\u4E00-\u9FAF]/;

const HINGLISH_MARKERS = [
  'kal', 'aaj', 'parso', 'subah', 'shaam', 'raat', 'karna', 'karni', 'karne',
  'lena', 'leni', 'bhejna', 'bhej', 'kharidna', 'banana', 'banane', 'socha',
  'sochna', 'aaya', 'yaar', 'bhai', 'zaroori', 'jaldi', 'mujhe', 'humko',
  'hain', 'hai', 'tha', 'raha', 'rahe', 'sakte', 'sakta', 'chahiye', 'baad',
  'pehle', 'mein', 'aur', 'nahi', 'nahin', 'kuch', 'bohot', 'bahut', 'abhi',
  'agle', 'hafte', 'mahine', 'matlab', 'toh', 'yaad', 'rakhna', 'sun', 'suno',
];

export function detectLanguage(text: string, fallbackCode = 'en-IN'): {
  language: string;
  isoCode: string;
  needsTranslation: boolean;
} {
  if (DEVANAGARI_RE.test(text)) {
    return { language: 'Hindi', isoCode: 'hi', needsTranslation: true };
  }
  if (TAMIL_RE.test(text)) return { language: 'Tamil', isoCode: 'ta', needsTranslation: true };
  if (TELUGU_RE.test(text)) return { language: 'Telugu', isoCode: 'te', needsTranslation: true };
  if (BENGALI_RE.test(text)) return { language: 'Bengali', isoCode: 'bn', needsTranslation: true };
  if (GUJARATI_RE.test(text)) return { language: 'Gujarati', isoCode: 'gu', needsTranslation: true };
  if (KANNADA_RE.test(text)) return { language: 'Kannada', isoCode: 'kn', needsTranslation: true };
  if (MALAYALAM_RE.test(text)) return { language: 'Malayalam', isoCode: 'ml', needsTranslation: true };
  if (GURMUKHI_RE.test(text)) return { language: 'Punjabi', isoCode: 'pa', needsTranslation: true };
  if (ARABIC_RE.test(text)) return { language: 'Arabic', isoCode: 'ar', needsTranslation: true };
  if (JAPANESE_RE.test(text)) return { language: 'Japanese', isoCode: 'ja', needsTranslation: true };

  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  let hinglishHits = 0;
  for (const w of words) {
    if (HINGLISH_MARKERS.includes(w)) hinglishHits++;
  }
  if (hinglishHits >= 2 || (words.length <= 10 && hinglishHits >= 1)) {
    return { language: 'Hinglish', isoCode: 'hi-en', needsTranslation: true };
  }

  if (fallbackCode.startsWith('es')) return { language: 'Spanish', isoCode: 'es', needsTranslation: true };
  if (fallbackCode.startsWith('fr')) return { language: 'French', isoCode: 'fr', needsTranslation: true };
  if (fallbackCode.startsWith('de')) return { language: 'German', isoCode: 'de', needsTranslation: true };

  return { language: 'English', isoCode: 'en', needsTranslation: false };
}

// Local Hinglish phrase converter so offline translation stays natural & readable
const HINGLISH_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(?:arey|arre|arrey|aare|hey|ok|okay)\s+suno(?:\s+yaar|\s+ji|\s+na)?[\s,.:;-]*/gi, ''],
  [/\bsuno(?:\s+yaar|\s+ji|\s+na)?[\s,.:;-]*/gi, ''],
  [/\b(?:matlab|basically toh|toh basically)\b/gi, ''],
  [/\bek\s+([a-z]+)\s+idea\s+aaya(?:\s+hai)?[\s—-]*/gi, 'I got an $1 idea: '],
  [/\bek\s+idea\s+aaya(?:\s+hai)?[\s—-]*/gi, 'I got an idea: '],
  [/\bidea\s+aaya(?:\s+hai)?[\s—-]*/gi, 'I got an idea: '],
  [/\byaad\s+rakhna(?:\s+hai)?\b/gi, 'remember to'],
  [/\bmujhe\b/gi, 'I'],
  [/\bkal\s+subah\b/gi, 'tomorrow morning'],
  [/\bkal\s+shaam\b/gi, 'tomorrow evening'],
  [/\bkal\s+evening\b/gi, 'tomorrow evening'],
  [/\bkal\s+morning\b/gi, 'tomorrow morning'],
  [/\baaj\s+shaam\b/gi, 'this evening'],
  [/\baaj\s+raat\b/gi, 'tonight'],
  [/\baaj\b/gi, 'today'],
  [/\bkal\b/gi, 'tomorrow'],
  [/\bparso\b/gi, 'day after tomorrow'],
  [/\bagle\s+hafte\b/gi, 'next week'],
  // Handle subject + verb Hinglish action clauses naturally before generic fallbacks
  [/\b((?:Dr\.|Mr\.|Mrs\.|Ms\.)?\s*[A-Za-z]+(?:\s+[A-Za-z]+){0,2})\s+ko\s+call\s+karna\s+zaroori\s+hai\b/gi, 'urgently call $1'],
  [/\b((?:Dr\.|Mr\.|Mrs\.|Ms\.)?\s*[A-Za-z]+(?:\s+[A-Za-z]+){0,2})\s+ko\s+call\s+karna(?:\s+hai)?\b/gi, 'call $1'],
  [/\b((?:Dr\.|Mr\.|Mrs\.|Ms\.)?\s*[A-Za-z]+(?:\s+[A-Za-z]+){0,2})\s+ko\s+message\s+karna(?:\s+hai)?\b/gi, 'message $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+banana\s+zaroori\s+hai\b/gi, 'urgently create $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+banana\s+hai\b/gi, 'create $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+bhejna\s+hai\b/gi, 'send $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+kharidna\s+hai\b/gi, 'buy $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+lena\s+hai\b/gi, 'get $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+leni\s+hai\b/gi, 'get $1'],
  [/\b([A-Za-z0-9]+(?:\s+[A-Za-z0-9]+){0,2})\s+check\s+karna(?:\s+hai)?\b/gi, 'check $1'],
  [/\bzaroori\s+hai\b/gi, 'is urgent'],
  [/\bzaroori\b/gi, 'important'],
  [/\bjaldi\b/gi, 'soon'],
  [/\bkarna\s+hai\b/gi, 'need to do'],
  [/\bkarni\s+hai\b/gi, 'need to do'],
  [/\bkarne\s+hain\b/gi, 'need to do'],
  [/\baur\b/gi, 'and'],
  [/\bke\s+liye\b/gi, 'for'],
  [/\bpe\b/gi, 'on'],
  [/\bse\s+pehle\b/gi, 'before'],
  [/\bke\s+baad\b/gi, 'after'],
  [/\bbaje\b/gi, "o'clock"],
  [/\bchahiye\b/gi, 'needed'],
  [/\bbahut\b/gi, 'very'],
  [/\bbohot\b/gi, 'very'],
  [/\bthoda\b/gi, 'a bit'],
  [/\bchhota\b/gi, 'small'],
  [/\bbada\b/gi, 'big'],
  [/\bsabji\b/gi, 'vegetables'],
  [/\bdoodh\b/gi, 'milk'],
  [/\bhai\b/gi, ''],
  [/\bhain\b/gi, ''],
  [/\btoh\b/gi, 'so'],
];

export function translateHinglishLocally(raw: string): string {
  let out = raw.trim();
  // Translate "X aur Y ke liye Z" -> "Z for X and Y" cleanly
  out = out.replace(
    /([A-Za-z\s]{3,40}?)\s+ke\s+liye\s+([A-Za-z\s]{3,45}?)(?=[.,;!?\n]|$)/gi,
    '$2 for $1'
  );
  // First normalize time words so subject capture below stays crisp
  out = out
    .replace(/\bkal\s+subah\b/gi, 'tomorrow morning')
    .replace(/\bkal\s+shaam\b/gi, 'tomorrow evening')
    .replace(/\bkal\s+evening\b/gi, 'tomorrow evening')
    .replace(/\bkal\s+morning\b/gi, 'tomorrow morning')
    .replace(/\baaj\s+shaam\b/gi, 'this evening')
    .replace(/\baaj\s+raat\b/gi, 'tonight');

  for (const [pattern, replacement] of HINGLISH_REPLACEMENTS) {
    out = out.replace(pattern, ` ${replacement} `);
  }
  out = out
    // Capitalize sentence starts nicely
    .replace(/([.!?]\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase())
    .replace(/\bcall\s+dr\.\s*/gi, 'call Dr. ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/:\s*—\s*/g, ': ')
    .trim();
  if (out.length > 0) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
    if (!/[.!?]$/.test(out)) out += '.';
  }
  return out;
}

// Opt-in free MyMemory public translation (no key required, gracefully falls back offline)
async function tryFreeOnlineTranslation(text: string, sourceIso: string): Promise<string | null> {
  if (!sourceIso || sourceIso === 'en' || sourceIso === 'hi-en') return null;
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=${sourceIso}|en`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { responseData?: { translatedText?: string } };
    const translated = data.responseData?.translatedText?.trim();
    if (translated && translated.toLowerCase() !== text.trim().toLowerCase()) {
      return translated;
    }
    return null;
  } catch {
    return null;
  }
}

function cleanFillers(text: string): string {
  let out = text
    .replace(/^(?:arey\s+|arre\s+|hey\s+|ok\s+|okay\s+|hi\s+)?(?:suno|listen)(?:\s+na|\s+yaar|\s+ji)?[\s,.:;-]*/i, '')
    .replace(/\b(um+|uh+|er+|ah+|hmm+|you know|i mean|sort of|kind of)\b[,\s]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
  if (out) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
    if (!/[.!?]$/.test(out)) out += '.';
  }
  return out;
}

function detectDueLabel(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (/\btoday|aaj\b/.test(lower)) {
    const timeMatch = lower.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/);
    return timeMatch ? `Today · ${timeMatch[1].toUpperCase()}` : 'Today';
  }
  if (/\btomorrow morning|kal subah\b/.test(lower)) return 'Tomorrow morning';
  if (/\btomorrow evening|kal shaam\b/.test(lower)) return 'Tomorrow evening';
  if (/\btomorrow|kal\b/.test(lower)) return 'Tomorrow';
  if (/\bday after tomorrow|parso\b/.test(lower)) return 'In 2 days';
  if (/\bnext week|agle hafte\b/.test(lower)) return 'Next week';
  if (/\bthis week|is hafte\b/.test(lower)) return 'This week';
  if (/\bweekend|saturday|sunday\b/.test(lower)) return 'This weekend';
  const dayMatch = lower.match(/\b(monday|tuesday|wednesday|thursday|friday)\b/);
  if (dayMatch) return dayMatch[1].charAt(0).toUpperCase() + dayMatch[1].slice(1);
  return undefined;
}

function detectPriority(text: string): Priority {
  const lower = text.toLowerCase();
  if (/\b(urgent|asap|zaroori|important|must|critical|immediately|jaldi|deadline|before \d)\b/.test(lower)) {
    return 'high';
  }
  if (/\b(maybe|later|someday|eventually|optional|nice to have|whenever)\b/.test(lower)) {
    return 'low';
  }
  return 'medium';
}

function classifyCategory(text: string): CategoryId {
  const lower = text.toLowerCase();
  if (/\b(buy|grocer|vegetables|sabji|milk|doodh|market|shop|order|pickup|amazon|pharmacy|store|errand|dentist|doctor|bill|pay)\b/.test(lower)) {
    return 'errands';
  }
  if (/\b(app|feature|product|client|meeting|launch|design|code|website|startup|demo|pitch|user|workflow|roadmap|team|deck|email)\b/.test(lower)) {
    return 'product';
  }
  if (/\b(budget|tax|invest|rent|salary|invoice|finance|savings|bank|money|rupee|dollar|expense)\b/.test(lower)) {
    return 'finance';
  }
  if (/\b(gym|workout|run|walk|yoga|sleep|water|doctor|health|diet|meditat|clinic|medicine)\b/.test(lower)) {
    return 'health';
  }
  if (/\b(read|book|course|learn|study|tutorial|podcast|lecture|notes|practice|language)\b/.test(lower)) {
    return 'learning';
  }
  if (/\b(story|song|paint|photo|video|reel|blog|write|recipe|chai|art|creative|idea|concept|pop-up|brand|sketch)\b/.test(lower)) {
    return 'creative';
  }
  return 'personal';
}

function extractTags(text: string, category: CategoryId): string[] {
  const lower = text.toLowerCase();
  const candidates: Array<[RegExp, string]> = [
    [/\b(app|mobile|ios|android|pwa)\b/, 'app-idea'],
    [/\b(grocer|vegetables|milk|market|shop|buy)\b/, 'groceries'],
    [/\b(call|phone|message|whatsapp|email|reply|follow up)\b/, 'follow-up'],
    [/\b(meeting|sync|demo|client)\b/, 'meeting'],
    [/\b(design|ui|ux|wireframe|logo)\b/, 'design'],
    [/\b(chai|coffee|food|recipe|popup|pop-up)\b/, 'food-idea'],
    [/\b(urgent|asap|zaroori|deadline)\b/, 'urgent'],
    [/\b(weekend|sunday|saturday)\b/, 'weekend'],
    [/\b(health|dentist|doctor|gym|walk)\b/, 'wellness'],
  ];
  const tags = new Set<string>();
  for (const [re, tag] of candidates) {
    if (re.test(lower)) tags.add(tag);
  }
  if (tags.size === 0) tags.add(category);
  return Array.from(tags).slice(0, 4);
}

function splitSentencesSafe(text: string): string[] {
  const PLACEHOLDER = '__DOT__';
  const protectedText = text.replace(
    /\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|e\.g|i\.e)\./gi,
    (m) => m.slice(0, -1) + PLACEHOLDER
  );
  return protectedText
    .split(/(?<=[.!?])\s+|\s+[—-]\s+|\s*;\s*|\band also\b/i)
    .map((s) => s.replaceAll(PLACEHOLDER, '.').trim())
    .filter((s) => s.length >= 6);
}

function extractTodos(englishText: string, rawText: string): TodoItem[] {
  const sentences = splitSentencesSafe(englishText);

  const actionCue =
    /\b(need to|have to|must|should|remember to|don't forget to|urgently|call|message|text|email|send|buy|pick up|get|create|build|make|check|book|schedule|reschedule|pay|submit|finish|write|ask|confirm|prepare|sketch|fix|order|review|ship|update|visit|clean|bring)\b/i;

  const extracted: TodoItem[] = [];
  const seen = new Set<string>();

  for (const s of sentences) {
    if (!actionCue.test(s)) continue;
    // Also split clauses joined by " and " when both sides contain distinct verbs
    const subClauses = s.split(/\s+and\s+(?=(?:urgently\s+)?(?:call|message|text|email|send|buy|pick up|get|create|build|make|check|book|schedule|reschedule|pay|submit|finish|write|ask|confirm|prepare|sketch|fix|order|review|ship|update|visit|clean|bring)\b)/i);
    for (const rawClause of subClauses) {
      let clean = rawClause
        .replace(/^(also|and|then|so|tomorrow|today|later|remember to|don't forget to|i need to|i have to|i should|we need to|we should|need to|have to)\s+/i, '')
        .replace(/[.!?]+$/, '')
        .trim();
      if (clean.length < 5) continue;
      if (clean.length > 110) clean = clean.slice(0, 107).trim() + '…';
      const norm = clean.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      extracted.push({
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text: clean.charAt(0).toUpperCase() + clean.slice(1),
        completed: false,
        priority: detectPriority(rawClause + ' ' + rawText),
        dueLabel: detectDueLabel(rawClause) || detectDueLabel(s),
        createdAt: Date.now(),
      });
    }
  }

  return extracted.slice(0, 6);
}

function buildTitle(englishText: string, todos: TodoItem[]): string {
  const cleaned = englishText
    .replace(
      /^(i got an?(?:\s+[a-z]+)?\s+idea|quick\s+(?:product\s+)?(?:idea|spark)|idea|note|remember|listen|hey|okay|so|today|tomorrow|this evening|this morning)[:,\s—-]*/i,
      ''
    )
    .trim();
  const firstClause = cleaned.split(/[.!?\n;—]/)[0]?.trim() || cleaned;
  const words = firstClause.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const snippet = words.slice(0, 7).join(' ');
    return snippet.charAt(0).toUpperCase() + snippet.slice(1) + (words.length > 7 ? '…' : '');
  }
  if (todos.length > 0) {
    return todos[0].text.split(/\s+/).slice(0, 6).join(' ');
  }
  return 'Captured voice spark';
}

function buildKeyPoints(englishText: string): string[] {
  const parts = splitSentencesSafe(englishText).filter((p) => p.length > 12);
  if (parts.length <= 1) return [];
  return parts.slice(0, 4);
}

function detectKind(englishText: string, todos: TodoItem[]): NoteKind {
  const hasIdea = /\b(idea|concept|what if|maybe we|could build|spark|brainstorm|vision|feature|app|story|design)\b/i.test(
    englishText
  );
  if (hasIdea && todos.length > 0) return 'mixed';
  if (todos.length > 0) return 'todo';
  if (hasIdea) return 'idea';
  return 'journal';
}

interface StructuredResult {
  title: string;
  kind: NoteKind;
  category: CategoryId;
  summary: string;
  keyPoints: string[];
  englishTranslation: string;
  detectedLanguage: string;
  todos: TodoItem[];
  tags: string[];
  needsReview: boolean;
  reviewReason?: string;
  engineUsed: CaptureNote['engineUsed'];
}

function buildPrompt(rawTranscript: string, langHint: string): string {
  return `You are Suno, a voice-note structuring assistant. The user spoke in ${langHint} (could be English, Hindi, Hinglish, or any language).
Transcribe/translate into clear natural English WITHOUT losing the original meaning or context, then structure it.
Return ONLY valid JSON with these exact keys:
{
  "detectedLanguage": "English|Hindi|Hinglish|Spanish|etc",
  "englishTranslation": "faithful natural English translation",
  "title": "concise 4-7 word title",
  "summary": "clean 1-2 sentence structured note",
  "keyPoints": ["short bullet 1", "short bullet 2"],
  "kind": "idea|todo|mixed|journal",
  "category": "product|personal|errands|creative|learning|health|finance",
  "tags": ["tag1", "tag2"],
  "todos": [{"text": "actionable task", "priority": "high|medium|low", "dueLabel": "Today|Tomorrow|optional"}],
  "needsReview": false,
  "reviewReason": ""
}
Original verbatim speech:
"""${rawTranscript}"""`;
}

function parseJsonResponse(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function coerceAIResult(
  json: Record<string, unknown>,
  rawTranscript: string,
  engineUsed: CaptureNote['engineUsed']
): StructuredResult {
  const validCategories: CategoryId[] = [
    'product', 'personal', 'errands', 'creative', 'learning', 'health', 'finance',
  ];
  const validKinds: NoteKind[] = ['idea', 'todo', 'mixed', 'journal'];
  const cat = String(json.category || 'personal') as CategoryId;
  const kind = String(json.kind || 'idea') as NoteKind;
  const todosRaw = Array.isArray(json.todos) ? json.todos : [];
  const todos: TodoItem[] = todosRaw
    .map((item) => {
      const obj = item as Record<string, unknown>;
      const text = String(obj.text || '').trim();
      if (!text) return null;
      const prio = String(obj.priority || 'medium');
      return {
        id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        completed: false,
        priority: prio === 'high' || prio === 'low' ? prio : 'medium',
        dueLabel: obj.dueLabel ? String(obj.dueLabel) : undefined,
        createdAt: Date.now(),
      } as TodoItem;
    })
    .filter((x): x is TodoItem => Boolean(x));

  return {
    title: String(json.title || 'Captured voice spark').slice(0, 80),
    kind: validKinds.includes(kind) ? kind : 'idea',
    category: validCategories.includes(cat) ? cat : 'personal',
    summary: String(json.summary || rawTranscript),
    keyPoints: Array.isArray(json.keyPoints)
      ? json.keyPoints.map((k) => String(k)).filter(Boolean).slice(0, 5)
      : [],
    englishTranslation: String(json.englishTranslation || rawTranscript),
    detectedLanguage: String(json.detectedLanguage || 'Auto'),
    todos,
    tags: Array.isArray(json.tags)
      ? json.tags.map((t) => String(t).replace(/^#/, '').toLowerCase()).slice(0, 5)
      : [],
    needsReview: Boolean(json.needsReview),
    reviewReason: json.reviewReason ? String(json.reviewReason) : undefined,
    engineUsed,
  };
}

async function tryGemini(rawTranscript: string, langHint: string, apiKey: string): Promise<StructuredResult | null> {
  if (!apiKey.trim()) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(rawTranscript, langHint) }] }],
          generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = parseJsonResponse(text);
    return parsed ? coerceAIResult(parsed, rawTranscript, 'gemini') : null;
  } catch {
    return null;
  }
}

async function tryGroq(rawTranscript: string, langHint: string, apiKey: string): Promise<StructuredResult | null> {
  if (!apiKey.trim()) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: buildPrompt(rawTranscript, langHint) }],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content || '';
    const parsed = parseJsonResponse(text);
    return parsed ? coerceAIResult(parsed, rawTranscript, 'groq') : null;
  } catch {
    return null;
  }
}

async function tryOllama(
  rawTranscript: string,
  langHint: string,
  endpoint: string,
  model: string
): Promise<StructuredResult | null> {
  try {
    const base = endpoint.replace(/\/$/, '');
    const res = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || 'llama3.2',
        prompt: buildPrompt(rawTranscript, langHint),
        format: 'json',
        stream: false,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    const parsed = parseJsonResponse(data.response || '');
    return parsed ? coerceAIResult(parsed, rawTranscript, 'ollama') : null;
  } catch {
    return null;
  }
}

export async function processTranscript(
  rawTranscript: string,
  speechLangCode: string,
  settings: AppSettings,
  engineOverride?: CaptureNote['engineUsed']
): Promise<StructuredResult> {
  const trimmed = rawTranscript.trim();
  const detected = detectLanguage(trimmed, speechLangCode);

  // 1. Optional BYO free-tier AI engine (never required!)
  if (settings.aiEngine === 'gemini' && settings.geminiApiKey) {
    const ai = await tryGemini(trimmed, detected.language, settings.geminiApiKey);
    if (ai) return ai;
  } else if (settings.aiEngine === 'groq' && settings.groqApiKey) {
    const ai = await tryGroq(trimmed, detected.language, settings.groqApiKey);
    if (ai) return ai;
  } else if (settings.aiEngine === 'ollama') {
    const ai = await tryOllama(trimmed, detected.language, settings.ollamaEndpoint, settings.ollamaModel);
    if (ai) return ai;
  }

  // 2. Free local translation & smart rule-based structuring
  let englishTranslation = cleanFillers(trimmed);
  let usedOnlineTranslate = false;

  if (detected.language === 'Hinglish') {
    englishTranslation = translateHinglishLocally(trimmed);
  } else if (detected.needsTranslation && settings.useOnlineTranslateFallback) {
    const translated = await tryFreeOnlineTranslation(trimmed, detected.isoCode);
    if (translated) {
      englishTranslation = cleanFillers(translated);
      usedOnlineTranslate = true;
    }
  }

  const category = classifyCategory(englishTranslation + ' ' + trimmed);
  const todos = extractTodos(englishTranslation, trimmed);
  const kind = detectKind(englishTranslation, todos);
  const title = buildTitle(englishTranslation, todos);
  const keyPoints = buildKeyPoints(englishTranslation);
  const tags = extractTags(englishTranslation + ' ' + trimmed, category);

  // Flag for friendly review when short/ambiguous or untranslated non-Latin script
  const nonLatinUntranslated =
    detected.needsTranslation &&
    detected.language !== 'Hinglish' &&
    !usedOnlineTranslate &&
    (DEVANAGARI_RE.test(englishTranslation) ||
      TAMIL_RE.test(englishTranslation) ||
      TELUGU_RE.test(englishTranslation) ||
      BENGALI_RE.test(englishTranslation));

  let needsReview = false;
  let reviewReason: string | undefined;
  if (nonLatinUntranslated) {
    needsReview = true;
    reviewReason = `Spoken in ${detected.language}. Listen back or enable online/AI translation to refine the English text.`;
  } else if (trimmed.split(/\s+/).length <= 4) {
    needsReview = true;
    reviewReason = 'Very short capture — play audio to double-check full context.';
  } else if (detected.language === 'Hinglish') {
    needsReview = true;
    reviewReason = 'Auto-translated from Hinglish locally — tap to refine any nuance.';
  }

  return {
    title,
    kind,
    category,
    summary: englishTranslation,
    keyPoints,
    englishTranslation,
    detectedLanguage: detected.language,
    todos,
    tags,
    needsReview,
    reviewReason,
    engineUsed: engineOverride || 'browser-local',
  };
}
