export type NoteKind = 'idea' | 'todo' | 'mixed' | 'journal';

export type CategoryId =
  | 'product'
  | 'personal'
  | 'errands'
  | 'creative'
  | 'learning'
  | 'health'
  | 'finance';

export type Priority = 'high' | 'medium' | 'low';

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  priority: Priority;
  dueLabel?: string;
  createdAt: number;
}

export interface CaptureNote {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  kind: NoteKind;
  category: CategoryId;
  summary: string;
  keyPoints: string[];
  rawTranscript: string;
  englishTranslation: string;
  detectedLanguage: string; // e.g., 'Hindi', 'Hinglish', 'English', 'Spanish', 'Auto'
  speechLangCode: string; // e.g., 'hi-IN', 'en-IN'
  todos: TodoItem[];
  tags: string[];
  audioDurationSec?: number;
  hasAudio: boolean;
  waveform?: number[]; // normalized 0..1 bars captured during recording
  needsReview: boolean;
  reviewReason?: string;
  starred: boolean;
  isSample?: boolean;
  editedByUser?: boolean;
  engineUsed: 'browser-local' | 'whisper-local' | 'gemini' | 'groq' | 'ollama' | 'manual';
}

export type AIEngineMode = 'browser-local' | 'whisper-local' | 'gemini' | 'groq' | 'ollama';

export interface AppSettings {
  wakeWordEnabled: boolean;
  wakePhrase: string;
  wakeSensitivity: 'strict' | 'normal' | 'relaxed';
  defaultLanguage: string; // BCP-47 e.g. 'en-IN', 'hi-IN'
  autoStopSeconds: number; // 0 = manual only
  playChimes: boolean;
  useOnlineTranslateFallback: boolean; // opt-in free MyMemory public translation for non-English
  aiEngine: AIEngineMode;
  geminiApiKey: string;
  groqApiKey: string;
  ollamaEndpoint: string;
  ollamaModel: string;
  theme: 'light' | 'dark';
}

export interface LanguageOption {
  code: string;
  label: string;
  shortLabel: string;
  nativeHint: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en-IN', label: 'Auto (English / Hinglish)', shortLabel: 'EN/HI', nativeHint: 'Great for Indian English & Hinglish' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी / Hinglish)', shortLabel: 'HI', nativeHint: 'Best for Hindi & mixed Hindi-English' },
  { code: 'en-US', label: 'English (US)', shortLabel: 'EN', nativeHint: 'Standard US English' },
  { code: 'en-GB', label: 'English (UK)', shortLabel: 'EN-UK', nativeHint: 'Standard UK English' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)', shortLabel: 'TA', nativeHint: 'Tamil voice capture' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)', shortLabel: 'TE', nativeHint: 'Telugu voice capture' },
  { code: 'mr-IN', label: 'Marathi (मराठी)', shortLabel: 'MR', nativeHint: 'Marathi voice capture' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)', shortLabel: 'BN', nativeHint: 'Bengali voice capture' },
  { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)', shortLabel: 'GU', nativeHint: 'Gujarati voice capture' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)', shortLabel: 'KN', nativeHint: 'Kannada voice capture' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)', shortLabel: 'ML', nativeHint: 'Malayalam voice capture' },
  { code: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)', shortLabel: 'PA', nativeHint: 'Punjabi voice capture' },
  { code: 'es-ES', label: 'Spanish (Español)', shortLabel: 'ES', nativeHint: 'Spanish voice capture' },
  { code: 'fr-FR', label: 'French (Français)', shortLabel: 'FR', nativeHint: 'French voice capture' },
  { code: 'de-DE', label: 'German (Deutsch)', shortLabel: 'DE', nativeHint: 'German voice capture' },
  { code: 'ja-JP', label: 'Japanese (日本語)', shortLabel: 'JA', nativeHint: 'Japanese voice capture' },
  { code: 'ar-SA', label: 'Arabic (العربية)', shortLabel: 'AR', nativeHint: 'Arabic voice capture' },
];

export const CATEGORY_META: Record<CategoryId, { label: string; color: string }> = {
  product: { label: 'Product & Work', color: 'var(--cat-product)' },
  personal: { label: 'Personal', color: 'var(--cat-personal)' },
  errands: { label: 'Errands', color: 'var(--cat-errands)' },
  creative: { label: 'Creative Spark', color: 'var(--cat-creative)' },
  learning: { label: 'Learning', color: 'var(--cat-learning)' },
  health: { label: 'Health', color: 'var(--cat-health)' },
  finance: { label: 'Finance', color: 'var(--cat-finance)' },
};

export const DEFAULT_SETTINGS: AppSettings = {
  wakeWordEnabled: false,
  wakePhrase: 'suno, hey suno, arey suno',
  wakeSensitivity: 'normal',
  defaultLanguage: 'en-IN',
  autoStopSeconds: 3.5,
  playChimes: true,
  useOnlineTranslateFallback: true,
  aiEngine: 'browser-local',
  geminiApiKey: '',
  groqApiKey: '',
  ollamaEndpoint: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
  theme: 'dark',
};
