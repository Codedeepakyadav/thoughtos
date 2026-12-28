import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  X,
  Volume2,
  Loader2,
} from 'lucide-react';
import type { AppSettings, CaptureNote, CategoryId, Priority, TodoItem } from '../types';
import { CATEGORY_META } from '../types';
import { AudioPlayer } from './AudioPlayer';
import { processTranscript } from '../lib/structurer';
import { relativeTime } from '../lib/voiceEngine';

interface NoteDetailDrawerProps {
  note: CaptureNote | null;
  settings: AppSettings;
  onClose: () => void;
  onUpdate: (updated: CaptureNote) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

type ContextTab = 'structured' | 'english' | 'original';

export const NoteDetailDrawer: React.FC<NoteDetailDrawerProps> = ({
  note,
  settings,
  onClose,
  onUpdate,
  onDelete,
  onToast,
}) => {
  const [tab, setTab] = useState<ContextTab>('structured');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [rawText, setRawText] = useState('');
  const [englishText, setEnglishText] = useState('');
  const [newTodoText, setNewTodoText] = useState('');
  const [restructuring, setRestructuring] = useState(false);

  useEffect(() => {
    if (!note) return;
    setTitle(note.title);
    setSummary(note.summary);
    setRawText(note.rawTranscript);
    setEnglishText(note.englishTranslation);
    setTab('structured');
    setNewTodoText('');
  }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!note) return null;

  const commitField = async (patch: Partial<CaptureNote>) => {
    await onUpdate({ ...note, ...patch, updatedAt: Date.now(), editedByUser: true });
  };

  const handleToggleTodo = async (todoId: string) => {
    const nextTodos = note.todos.map((t) =>
      t.id === todoId ? { ...t, completed: !t.completed } : t
    );
    await commitField({ todos: nextTodos });
  };

  const handleCyclePriority = async (todoId: string) => {
    const order: Priority[] = ['low', 'medium', 'high'];
    const nextTodos = note.todos.map((t) => {
      if (t.id !== todoId) return t;
      const next = order[(order.indexOf(t.priority) + 1) % order.length];
      return { ...t, priority: next };
    });
    await commitField({ todos: nextTodos });
  };

  const handleDeleteTodo = async (todoId: string) => {
    await commitField({ todos: note.todos.filter((t) => t.id !== todoId) });
  };

  const handleAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTodoText.trim();
    if (!text) return;
    const item: TodoItem = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      completed: false,
      priority: 'medium',
      createdAt: Date.now(),
    };
    setNewTodoText('');
    await commitField({ todos: [...note.todos, item] });
  };

  const handleRestructure = async () => {
    const source = rawText.trim() || englishText.trim();
    if (!source) return;
    setRestructuring(true);
    const res = await processTranscript(source, note.speechLangCode, settings);
    setTitle(res.title);
    setSummary(res.summary);
    setEnglishText(res.englishTranslation);
    await commitField({
      title: res.title,
      summary: res.summary,
      keyPoints: res.keyPoints,
      rawTranscript: rawText.trim(),
      englishTranslation: res.englishTranslation,
      detectedLanguage: res.detectedLanguage,
      category: res.category,
      kind: res.kind,
      tags: res.tags,
      needsReview: false,
      reviewReason: undefined,
      engineUsed: res.engineUsed,
      // Keep completed user tasks intact while adding any new extracted ones
      todos: [
        ...note.todos,
        ...res.todos.filter(
          (nt) => !note.todos.some((et) => et.text.toLowerCase() === nt.text.toLowerCase())
        ),
      ],
    });
    setRestructuring(false);
    setTab('structured');
    onToast('Re-structured from updated transcript');
  };

  const handleCopyMarkdown = () => {
    const md = [
      `# ${note.title}`,
      `${note.summary}`,
      note.todos.length
        ? '\n## Action Items\n' +
          note.todos.map((t) => `- [${t.completed ? 'x' : ' '}] ${t.text}`).join('\n')
        : '',
      `\n---\nOriginal (${note.detectedLanguage}): ${note.rawTranscript}`,
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(md);
    onToast('Copied structured note as Markdown');
  };

  const cat = CATEGORY_META[note.category];

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Note details and original audio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge-lang">{note.detectedLanguage} → EN</span>
            <select
              className="lang-select"
              style={{ height: 28, fontSize: '0.76rem' }}
              value={note.category}
              onChange={(e) => commitField({ category: e.target.value as CategoryId })}
              aria-label="Category"
            >
              {Object.entries(CATEGORY_META).map(([id, meta]) => (
                <option key={id} value={id}>
                  {meta.label}
                </option>
              ))}
            </select>
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
              {relativeTime(note.createdAt)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className={`note-star-btn ${note.starred ? 'starred' : ''}`}
              onClick={() => commitField({ starred: !note.starred })}
              aria-label={note.starred ? 'Unstar idea' : 'Star idea'}
              title="Star idea"
            >
              <Star size={17} fill={note.starred ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 34, height: 34 }}
              onClick={onClose}
              aria-label="Close drawer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {/* Editable Title */}
          <div>
            <input
              className="drawer-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (title.trim() && title.trim() !== note.title) {
                  commitField({ title: title.trim() });
                }
              }}
              aria-label="Note title"
            />
            {note.tags.length > 0 && (
              <div className="tags-row" style={{ marginTop: 8 }}>
                <span className="cat-dot" style={{ background: cat.color, alignSelf: 'center' }} />
                {note.tags.map((tag) => (
                  <span key={tag} className="tag-pill">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Review Notice if flagged */}
          {note.needsReview && (
            <div className="info-banner">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <strong>Worth a quick double-check</strong>
                <div style={{ marginTop: 2 }}>
                  {note.reviewReason || 'Listen to the original audio or inspect the transcript to refine.'}
                </div>
              </div>
              <button
                type="button"
                className="btn-pill"
                style={{
                  height: 28,
                  padding: '0 10px',
                  fontSize: '0.75rem',
                  background: 'rgba(255,255,255,0.7)',
                  color: 'var(--accent-amber-ink)',
                }}
                onClick={() => commitField({ needsReview: false, reviewReason: undefined })}
              >
                Looks good
              </button>
            </div>
          )}

          {/* Original Audio Playback */}
          <div>
            <div className="section-label">
              <span>Original Audio Recording</span>
              <span>{note.hasAudio ? 'Saved locally on device' : note.isSample ? 'Demo sample' : 'Text note'}</span>
            </div>
            {note.hasAudio ? (
              <AudioPlayer
                noteId={note.id}
                title={note.title}
                durationSec={note.audioDurationSec}
                waveform={note.waveform}
              />
            ) : (
              <div className="info-banner cobalt">
                <Volume2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  {note.isSample
                    ? 'This is a sample idea to showcase Hinglish/Hindi structuring. Tap the orange Suno orb to record and replay your real voice!'
                    : 'This note was typed without audio.'}
                </span>
              </div>
            )}
          </div>

          {/* Context Comparison Tabs */}
          <div>
            <div className="context-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'structured'}
                className={`context-tab ${tab === 'structured' ? 'active' : ''}`}
                onClick={() => setTab('structured')}
              >
                Structured Idea
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'english'}
                className={`context-tab ${tab === 'english' ? 'active' : ''}`}
                onClick={() => setTab('english')}
              >
                English Translation
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'original'}
                className={`context-tab ${tab === 'original' ? 'active' : ''}`}
                onClick={() => setTab('original')}
              >
                Original ({note.detectedLanguage})
              </button>
            </div>

            <div style={{ marginTop: 12 }}>
              {tab === 'structured' && (
                <>
                  <textarea
                    className="manual-textarea"
                    style={{ minHeight: 96 }}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    onBlur={() => {
                      if (summary.trim() !== note.summary) commitField({ summary: summary.trim() });
                    }}
                    aria-label="Structured summary"
                  />
                  {note.keyPoints.length > 0 && (
                    <ul className="structured-points">
                      {note.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {tab === 'english' && (
                <>
                  <textarea
                    className="manual-textarea"
                    style={{ minHeight: 112 }}
                    value={englishText}
                    onChange={(e) => setEnglishText(e.target.value)}
                    onBlur={() => {
                      if (englishText.trim() !== note.englishTranslation) {
                        commitField({ englishTranslation: englishText.trim() });
                      }
                    }}
                    aria-label="English translation"
                  />
                  <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                    Faithful translation kept alongside your original spoken words so meaning is never lost.
                  </p>
                </>
              )}

              {tab === 'original' && (
                <>
                  <textarea
                    className="manual-textarea"
                    style={{ minHeight: 112 }}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    aria-label="Original verbatim transcript"
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      marginTop: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      Fix any misheard word above, then re-structure.
                    </span>
                    <button
                      type="button"
                      className="btn-pill btn-soft"
                      style={{ height: 32, fontSize: '0.8rem' }}
                      disabled={restructuring}
                      onClick={handleRestructure}
                    >
                      {restructuring ? (
                        <Loader2 size={14} className="spin" />
                      ) : (
                        <RefreshCw size={14} />
                      )}
                      Save & re-structure
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Actionable To-Dos */}
          <div>
            <div className="section-label">
              <span>Action Items / To-Dos</span>
              <span>
                {note.todos.filter((t) => t.completed).length}/{note.todos.length} done
              </span>
            </div>
            <div className="todo-list">
              {note.todos.map((t) => (
                <div key={t.id} className={`todo-item ${t.completed ? 'done' : ''}`} style={{ padding: '11px 13px' }}>
                  <button
                    type="button"
                    className={`todo-checkbox ${t.completed ? 'checked' : ''}`}
                    onClick={() => handleToggleTodo(t.id)}
                    aria-label={t.completed ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {t.completed && <Check size={13} strokeWidth={3} />}
                  </button>
                  <div className="todo-body">
                    <div className="todo-text" style={{ fontSize: '0.9rem' }}>
                      {t.text}
                    </div>
                    <div className="todo-sub">
                      <button
                        type="button"
                        className={`priority-pill priority-${t.priority}`}
                        onClick={() => handleCyclePriority(t.id)}
                        title="Click to cycle priority"
                      >
                        {t.priority}
                      </button>
                      {t.dueLabel && <span>{t.dueLabel}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="note-star-btn"
                    onClick={() => handleDeleteTodo(t.id)}
                    aria-label="Remove task"
                    title="Remove task"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddTodo} className="quick-add-todo" style={{ marginTop: 10, padding: '5px 5px 5px 14px' }}>
              <input
                type="text"
                placeholder="Add another action item from this idea…"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
              />
              <button type="submit" className="btn-pill btn-soft" style={{ height: 32, padding: '0 12px' }}>
                <Plus size={14} /> Add
              </button>
            </form>
          </div>
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="btn-pill btn-danger-soft"
            onClick={async () => {
              await onDelete(note.id);
              onClose();
            }}
          >
            <Trash2 size={15} />
            Delete
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-pill btn-secondary" onClick={handleCopyMarkdown}>
              <Copy size={15} />
              Copy Markdown
            </button>
            <button type="button" className="btn-pill btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
