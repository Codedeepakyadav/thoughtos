import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  FileText,
  KeyRound,
  Mic,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AIEngineMode, AppSettings, CaptureNote } from '../types';
import { LANGUAGE_OPTIONS } from '../types';
import { exportNotesAsMarkdown, getAudioStorageBytes } from '../lib/storage';
import { formatBytes } from '../lib/voiceEngine';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  notes: CaptureNote[];
  onClose: () => void;
  onChange: (next: AppSettings) => void;
  onImportNotes: (notes: CaptureNote[]) => Promise<void>;
  onClearSamples: () => Promise<void>;
  onResetAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ENGINE_CARDS: Array<{
  id: AIEngineMode;
  title: string;
  desc: string;
  badge: string;
}> = [
  {
    id: 'browser-local',
    title: 'Browser Speech + Local Structurer',
    desc: 'Free, instant, zero downloads. Works offline for structuring and Hinglish conversion; optional free online translation for non-Latin scripts.',
    badge: 'Recommended · Free',
  },
  {
    id: 'gemini',
    title: 'Google Gemini (Your Free API Key)',
    desc: 'Bring a free-tier key from Google AI Studio for best-in-class Hindi, Hinglish, and multilingual translation + deep structuring.',
    badge: 'Optional · Free tier',
  },
  {
    id: 'groq',
    title: 'Groq Llama 3.3 (Your Free API Key)',
    desc: 'Ultra-fast free-tier structuring directly from your browser using your own Groq key. Never touches a Suno server.',
    badge: 'Optional · Fast',
  },
  {
    id: 'ollama',
    title: 'Local Ollama (100% On-Device Desktop)',
    desc: 'Connect to Ollama running on your laptop (e.g. llama3.2 / qwen2.5) for private offline AI structuring.',
    badge: '100% Offline AI',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  notes,
  onClose,
  onChange,
  onImportNotes,
  onClearSamples,
  onResetAll,
  onToast,
}) => {
  const [audioBytes, setAudioBytes] = useState(0);

  useEffect(() => {
    if (isOpen) {
      getAudioStorageBytes().then(setAudioBytes);
    }
  }, [isOpen, notes]);

  if (!isOpen) return null;

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: Date.now(), notes }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suno-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported JSON backup');
  };

  const handleExportMarkdown = () => {
    const md = exportNotesAsMarkdown(notes);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suno-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Exported Markdown notebook');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { notes?: CaptureNote[] } | CaptureNote[];
        const list = Array.isArray(parsed) ? parsed : parsed.notes;
        if (!Array.isArray(list)) throw new Error('Invalid format');
        await onImportNotes(list);
        onToast(`Imported ${list.length} note(s)`);
      } catch {
        onToast('Could not parse backup JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const hasSamples = notes.some((n) => n.isSample);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Suno settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2>ThoughtOS Settings &amp; Engines</h2>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 34, height: 34 }}
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Wake Word */}
          <div className="setting-group">
            <div className="section-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Mic size={13} /> Wake Triggers &amp; Dynamic Island
              </span>
            </div>

            <div className="setting-row">
              <div className="setting-row-info">
                <strong>Always listen in-app for wake triggers</strong>
                <span>Summons the Dynamic Island when you say &ldquo;Suno&rdquo;, &ldquo;Hey Suno&rdquo;, or &ldquo;Arey Suno&rdquo;.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.wakeWordEnabled}
                className={`toggle-switch ${settings.wakeWordEnabled ? 'on' : ''}`}
                onClick={() => update('wakeWordEnabled', !settings.wakeWordEnabled)}
              />
            </div>

            <div className="setting-row" style={{ flexWrap: 'wrap' }}>
              <div className="setting-row-info">
                <strong>Wake phrases (comma-separated)</strong>
                <span>Also recognizes Hindi &ldquo;सुनो&rdquo;, &ldquo;हे सुनो&rdquo;, and &ldquo;अरे सुनो&rdquo; automatically.</span>
              </div>
              <input
                className="field-input"
                style={{ maxWidth: 230, height: 34 }}
                value={settings.wakePhrase}
                onChange={(e) => update('wakePhrase', e.target.value)}
                placeholder="suno, hey suno, arey suno"
              />
            </div>

            <div className="setting-row">
              <div className="setting-row-info">
                <strong>Default listening language</strong>
                <span>Auto (EN/HI) works nicely for Hinglish and Indian English.</span>
              </div>
              <select
                className="lang-select"
                value={settings.defaultLanguage}
                onChange={(e) => update('defaultLanguage', e.target.value)}
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.shortLabel} — {l.label.split(' ')[0]}
                  </option>
                ))}
              </select>
            </div>

            <div className="setting-row">
              <div className="setting-row-info">
                <strong>Auto-stop after pause</strong>
                <span>Automatically saves & structures when you finish speaking.</span>
              </div>
              <select
                className="lang-select"
                value={settings.autoStopSeconds}
                onChange={(e) => update('autoStopSeconds', Number(e.target.value))}
              >
                <option value={2.5}>2.5 sec</option>
                <option value={3.5}>3.5 sec</option>
                <option value={5}>5 sec</option>
                <option value={0}>Manual only</option>
              </select>
            </div>

            <div className="setting-row">
              <div className="setting-row-info">
                <strong>Gentle chime sounds</strong>
                <span>Plays a soft tone when Suno wakes up and saves your idea.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.playChimes}
                className={`toggle-switch ${settings.playChimes ? 'on' : ''}`}
                onClick={() => update('playChimes', !settings.playChimes)}
              />
            </div>
          </div>

          {/* Free & Local AI Engines */}
          <div className="setting-group">
            <div className="section-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Cpu size={13} /> Transcription & Structuring Engine (Free)
              </span>
            </div>

            {ENGINE_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                className={`engine-card ${settings.aiEngine === card.id ? 'selected' : ''}`}
                onClick={() => update('aiEngine', card.id)}
              >
                <Sparkles
                  size={18}
                  style={{
                    color:
                      settings.aiEngine === card.id
                        ? 'var(--accent-primary)'
                        : 'var(--ink-muted)',
                    marginTop: 2,
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{card.title}</strong>
                    <span className="badge-sample">{card.badge}</span>
                  </div>
                  <p>{card.desc}</p>
                </div>
              </button>
            ))}

            {settings.aiEngine === 'browser-local' && (
              <div className="setting-row">
                <div className="setting-row-info">
                  <strong>Free online translation fallback</strong>
                  <span>Uses MyMemory (no key) only for non-Latin scripts like Hindi, Tamil, Spanish.</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.useOnlineTranslateFallback}
                  className={`toggle-switch ${settings.useOnlineTranslateFallback ? 'on' : ''}`}
                  onClick={() =>
                    update('useOnlineTranslateFallback', !settings.useOnlineTranslateFallback)
                  }
                />
              </div>
            )}

            {settings.aiEngine === 'gemini' && (
              <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="setting-row-info">
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <KeyRound size={14} /> Gemini API Key (stored only in your browser)
                  </strong>
                </div>
                <input
                  type="password"
                  className="field-input"
                  placeholder="AIza…"
                  value={settings.geminiApiKey}
                  onChange={(e) => update('geminiApiKey', e.target.value)}
                />
              </div>
            )}

            {settings.aiEngine === 'groq' && (
              <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="setting-row-info">
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <KeyRound size={14} /> Groq API Key (stored only in your browser)
                  </strong>
                </div>
                <input
                  type="password"
                  className="field-input"
                  placeholder="gsk_…"
                  value={settings.groqApiKey}
                  onChange={(e) => update('groqApiKey', e.target.value)}
                />
              </div>
            )}

            {settings.aiEngine === 'ollama' && (
              <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <input
                  className="field-input"
                  placeholder="http://localhost:11434"
                  value={settings.ollamaEndpoint}
                  onChange={(e) => update('ollamaEndpoint', e.target.value)}
                />
                <input
                  className="field-input"
                  placeholder="Model name (e.g. llama3.2, qwen2.5)"
                  value={settings.ollamaModel}
                  onChange={(e) => update('ollamaModel', e.target.value)}
                />
              </div>
            )}

            <div className="info-banner teal">
              <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                <strong>Local-first privacy:</strong> Your audio recordings ({formatBytes(audioBytes)} saved) and notes live directly inside your device&apos;s IndexedDB — no account or paid backend required.
              </span>
            </div>
          </div>

          {/* Data & Backup */}
          <div className="setting-group">
            <div className="section-label">Backup & Workspace Data</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn-pill btn-secondary" onClick={handleExportMarkdown}>
                <FileText size={15} /> Export Markdown
              </button>
              <button type="button" className="btn-pill btn-secondary" onClick={handleExportJson}>
                <Download size={15} /> Export JSON
              </button>
              <label className="btn-pill btn-secondary" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> Import JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  style={{ display: 'none' }}
                />
              </label>
              {hasSamples && (
                <button type="button" className="btn-pill btn-soft" onClick={onClearSamples}>
                  Remove demo samples
                </button>
              )}
              <button
                type="button"
                className="btn-pill btn-danger-soft"
                onClick={async () => {
                  if (window.confirm('Delete all local notes and audio recordings on this device?')) {
                    await onResetAll();
                  }
                }}
              >
                <Trash2 size={15} /> Reset vault
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
