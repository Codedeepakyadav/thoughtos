// Browser SpeechRecognition + phonetic "Suno" wake-word matcher + Audio level recorder.

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

// Phonetic aliases for "Suno", "Hey Suno", and "Arey Suno" across English & Devanagari recognizers
export const DEFAULT_WAKE_TRIGGERS = ['suno', 'hey suno', 'arey suno'];

const SUNO_BASE_ALIASES = [
  'arey suno',
  'arre suno',
  'are suno',
  'aare suno',
  'array suno',
  'arrey suno',
  'arey su no',
  'hey suno',
  'ok suno',
  'okay suno',
  'hello suno',
  'suno',
  'su no',
  'sunno',
  'soono',
  'sunoo',
  'soonoh',
  'suna',
  'sunao',
  'sunoh',
  'अरे सुनो',
  'अरे सुन',
  'हे सुनो',
  'ओके सुनो',
  'सुनो',
  'सुनों',
  'सुन ना',
  'सुना',
];

const RELAXED_EXTRA_ALIASES = ['sano', 'zuno', 'sono', 'soon know', 'so know', 'sun', 'सुन'];

function formatTriggerLabel(raw: string): string {
  if (/arey|arre|are\s|array|arrey|aare|अरे/i.test(raw)) return 'Arey Suno';
  if (/hey|हे/i.test(raw)) return 'Hey Suno';
  if (/ok|okay|ओके/i.test(raw)) return 'OK Suno';
  if (/suno|su no|sunno|soono|सुनो|सुनों/i.test(raw)) return 'Suno';
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function parseWakePhrases(input: string): string[] {
  const parts = input
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  return parts.length > 0 ? parts : [...DEFAULT_WAKE_TRIGGERS];
}

export function matchWakePhrase(
  transcript: string,
  customPhrase = 'suno, hey suno, arey suno',
  sensitivity: 'strict' | 'normal' | 'relaxed' = 'normal'
): { matched: boolean; matchedPhrase: string; afterWakeText: string } {
  const normalized = transcript.toLowerCase().replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return { matched: false, matchedPhrase: '', afterWakeText: '' };

  const customList = parseWakePhrases(customPhrase);
  const onlyDefaults = customList.every((p) =>
    ['suno', 'hey suno', 'arey suno', 'arre suno', 'are suno'].includes(p)
  );

  let candidates: string[] = [];
  if (!onlyDefaults) {
    candidates = Array.from(
      new Set([
        ...customList,
        ...customList.map((p) => `hey ${p}`),
        ...customList.map((p) => `arey ${p}`),
        ...SUNO_BASE_ALIASES,
      ])
    );
  } else if (sensitivity === 'strict') {
    candidates = [
      'arey suno',
      'arre suno',
      'are suno',
      'hey suno',
      'suno',
      'अरे सुनो',
      'हे सुनो',
      'सुनो',
      'सुनों',
    ];
  } else if (sensitivity === 'relaxed') {
    candidates = [...SUNO_BASE_ALIASES, ...RELAXED_EXTRA_ALIASES];
  } else {
    candidates = SUNO_BASE_ALIASES;
  }

  // Sort longest first so "arey suno" and "hey suno" match & strip cleanly before "suno"
  const sorted = [...candidates].sort((a, b) => b.length - a.length);
  for (const phrase of sorted) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, 'i');
    const m = re.exec(normalized);
    if (m) {
      const idx = m.index + m[0].length;
      return {
        matched: true,
        matchedPhrase: formatTriggerLabel(phrase),
        afterWakeText: normalized.slice(idx).trim(),
      };
    }
  }
  return { matched: false, matchedPhrase: '', afterWakeText: '' };
}

export function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const options = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of options) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const DEMO_SCENARIOS = [
  {
    label: 'Hinglish Idea',
    langCode: 'hi-IN',
    transcript:
      'Suno ek app idea aaya hai — local doctors aur patients ke liye voice prescription summary. Kal evening UI sketch banana hai aur Dr. Mehta ko call karna zaroori hai.',
  },
  {
    label: 'Hindi To-Do',
    langCode: 'hi-IN',
    transcript:
      'आज शाम को दूध और सब्ज़ी लानी है। और कल सुबह 10 बजे बैंक को कॉल करके नया कार्ड चेक करना है।',
  },
  {
    label: 'English Spark',
    langCode: 'en-IN',
    transcript:
      'Quick idea: turn Sunday walk voice rambles into a weekly reflection newsletter. Remind me to draft the first template tomorrow and ask Priya for feedback.',
  },
  {
    label: 'Spanish Note',
    langCode: 'es-ES',
    transcript:
      'Necesito comprar café mañana y llamar a Carlos antes del viernes para confirmar la reunión del proyecto.',
  },
];
