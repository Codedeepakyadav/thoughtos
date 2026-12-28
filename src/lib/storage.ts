// Local-first IndexedDB storage for notes AND original voice audio blobs.
import type { AppSettings, CaptureNote } from '../types';
import { DEFAULT_SETTINGS } from '../types';

const DB_NAME = 'suno-vault-v1';
const DB_VERSION = 1;
const NOTES_STORE = 'notes';
const AUDIO_STORE = 'audio';
const SETTINGS_KEY = 'thoughtos_settings_v2';
const SEEDED_KEY = 'suno_seeded_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(NOTES_STORE)) {
        db.createObjectStore(NOTES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllNotes(): Promise<CaptureNote[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(NOTES_STORE, 'readonly');
      const store = tx.objectStore(NOTES_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as CaptureNote[]) || [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveNote(note: CaptureNote): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(NOTES_STORE, 'readwrite');
    tx.objectStore(NOTES_STORE).put(note);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteNoteAndAudio(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([NOTES_STORE, AUDIO_STORE], 'readwrite');
    tx.objectStore(NOTES_STORE).delete(id);
    tx.objectStore(AUDIO_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_STORE).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getAudioStorageBytes(): Promise<number> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const store = tx.objectStore(AUDIO_STORE);
      const req = store.openCursor();
      let total = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as Blob;
          if (val && typeof val.size === 'number') total += val.size;
          cursor.continue();
        } else {
          resolve(total);
        }
      };
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

export async function clearAllVaultData(): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([NOTES_STORE, AUDIO_STORE], 'readwrite');
    tx.objectStore(NOTES_STORE).clear();
    tx.objectStore(AUDIO_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota
  }
}

export function hasBeenSeeded(): boolean {
  try {
    return localStorage.getItem(SEEDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSeeded(): void {
  try {
    localStorage.setItem(SEEDED_KEY, '1');
  } catch {
    // ignore
  }
}

export function exportNotesAsMarkdown(notes: CaptureNote[]): string {
  const lines: string[] = [
    '# Suno Voice Notes & Ideas Backup',
    `Exported: ${new Date().toLocaleString()}`,
    '',
  ];
  for (const n of notes) {
    lines.push(`## ${n.title}`);
    lines.push(`- **Language:** ${n.detectedLanguage} → English`);
    lines.push(`- **Category:** ${n.category} | **Created:** ${new Date(n.createdAt).toLocaleString()}`);
    if (n.tags.length) lines.push(`- **Tags:** ${n.tags.map((t) => `#${t}`).join(' ')}`);
    lines.push('');
    lines.push('### Structured Summary');
    lines.push(n.summary);
    if (n.keyPoints.length) {
      lines.push('');
      for (const kp of n.keyPoints) lines.push(`- ${kp}`);
    }
    if (n.todos.length) {
      lines.push('');
      lines.push('### Action Items');
      for (const t of n.todos) {
        const due = t.dueLabel ? ` (${t.dueLabel})` : '';
        lines.push(`- [${t.completed ? 'x' : ' '}] ${t.text}${due}`);
      }
    }
    if (n.rawTranscript && n.rawTranscript !== n.englishTranslation) {
      lines.push('');
      lines.push('### Original Transcript (Verbatim)');
      lines.push(`> ${n.rawTranscript}`);
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }
  return lines.join('\n');
}
