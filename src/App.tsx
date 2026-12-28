import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  LayoutGrid,
  Lightbulb,
  Mic,
  Moon,
  Plus,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import type { AppSettings, CaptureNote, CategoryId, TodoItem } from './types';
import { CATEGORY_META } from './types';
import {
  clearAllVaultData,
  deleteNoteAndAudio,
  getAllNotes,
  hasBeenSeeded,
  loadSettings,
  markSeeded,
  saveNote,
  saveSettings,
} from './lib/storage';
import { createSampleNotes } from './lib/sampleNotes';
import { playWakeChime } from './lib/sound';
import {
  getSpeechRecognitionCtor,
  isSpeechSupported,
  matchWakePhrase,
  relativeTime,
  type SpeechRecognitionLike,
} from './lib/voiceEngine';
import { AudioPlayer } from './components/AudioPlayer';
import { DynamicIsland } from './components/DynamicIsland';
import { ArcReactorIcon } from './components/ArcReactorIcon';
import { NoteDetailDrawer } from './components/NoteDetailDrawer';
import { SettingsModal } from './components/SettingsModal';
import { ShareInstallModal } from './components/ShareInstallModal';

type ViewTab = 'all' | 'todos' | 'ideas' | 'review';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [notes, setNotes] = useState<CaptureNote[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [loaded, setLoaded] = useState(false);

  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);

  const [islandOpen, setIslandOpen] = useState(false);
  const [captureInitialText, setCaptureInitialText] = useState('');
  const [matchedTrigger, setMatchedTrigger] = useState('');

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [quickTodoText, setQuickTodoText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [wakeStatusText, setWakeStatusText] = useState<'off' | 'listening' | 'unsupported'>('off');

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  // Load local IndexedDB vault
  useEffect(() => {
    let active = true;
    (async () => {
      const existing = await getAllNotes();
      if (!active) return;
      if (existing.length === 0 && !hasBeenSeeded()) {
        const samples = createSampleNotes();
        for (const s of samples) await saveNote(s);
        markSeeded();
        setNotes(samples);
      } else {
        setNotes(existing);
      }
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Handle ?capture=1 deep link for iOS Shortcuts / Action Button / Android Shortcut
  useEffect(() => {
    if (!loaded) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('capture') === '1' || params.get('action') === 'capture') {
      setMatchedTrigger('Shortcut');
      setIslandOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [loaded]);

  // PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const triggerIsland = useCallback(
    (triggerLabel = '', initial = '') => {
      if (settings.playChimes) playWakeChime();
      setCaptureInitialText(initial);
      setMatchedTrigger(triggerLabel);
      setIslandOpen(true);
    },
    [settings.playChimes]
  );

  // Continuous in-app wake-word listener for "suno", "hey suno", "arey suno"
  useEffect(() => {
    const stopWake = () => {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.onend = null;
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
    };

    if (!settings.wakeWordEnabled || islandOpen || settingsOpen) {
      stopWake();
      setWakeStatusText(
        !settings.wakeWordEnabled ? 'off' : isSpeechSupported() ? 'listening' : 'unsupported'
      );
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setWakeStatusText('unsupported');
      return;
    }

    let cancelled = false;
    const rec = new SpeechCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = settings.defaultLanguage;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (!cancelled) setWakeStatusText('listening');
    };

    rec.onresult = (event) => {
      if (cancelled) return;
      let latest = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        latest += (event.results[i][0]?.transcript || '') + ' ';
      }
      const match = matchWakePhrase(latest, settings.wakePhrase, settings.wakeSensitivity);
      if (match.matched) {
        cancelled = true;
        stopWake();
        triggerIsland(match.matchedPhrase, match.afterWakeText);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        cancelled = true;
        stopWake();
        updateSettings({ ...settings, wakeWordEnabled: false });
        showToast('Microphone permission needed for wake words');
      }
    };

    rec.onend = () => {
      if (!cancelled && wakeRecRef.current === rec) {
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    wakeRecRef.current = rec;
    try {
      rec.start();
      setWakeStatusText('listening');
    } catch {
      setWakeStatusText('off');
    }

    return () => {
      cancelled = true;
      stopWake();
    };
  }, [
    settings.wakeWordEnabled,
    settings.wakePhrase,
    settings.wakeSensitivity,
    settings.defaultLanguage,
    islandOpen,
    settingsOpen,
    triggerIsland,
    updateSettings,
    showToast,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (selectedNoteId) setSelectedNoteId(null);
        else if (settingsOpen) setSettingsOpen(false);
        else if (shareOpen) setShareOpen(false);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!islandOpen) triggerIsland('');
        return;
      }

      if (
        e.code === 'Space' &&
        !inEditable &&
        !islandOpen &&
        !selectedNoteId &&
        !settingsOpen &&
        !shareOpen
      ) {
        e.preventDefault();
        triggerIsland('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [islandOpen, selectedNoteId, settingsOpen, shareOpen, triggerIsland]);

  const handleSaveNote = useCallback(async (note: CaptureNote) => {
    await saveNote(note);
    setNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
  }, []);

  const handleUpdateNote = useCallback(async (updated: CaptureNote) => {
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  }, []);

  const handleDeleteNote = useCallback(
    async (id: string) => {
      await deleteNoteAndAudio(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      showToast('Deleted thought & local audio');
    },
    [showToast]
  );

  const handleToggleNoteTodo = async (note: CaptureNote, todoId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated: CaptureNote = {
      ...note,
      updatedAt: Date.now(),
      todos: note.todos.map((t) => (t.id === todoId ? { ...t, completed: !t.completed } : t)),
    };
    await handleUpdateNote(updated);
  };

  const handleQuickAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickTodoText.trim();
    if (!text) return;
    setQuickTodoText('');
    const now = Date.now();
    const item: TodoItem = {
      id: `todo-${now}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      completed: false,
      priority: 'medium',
      dueLabel: 'Today',
      createdAt: now,
    };
    const existingInbox = notes.find((n) => n.id === 'thoughtos-quick-tasks');
    if (existingInbox) {
      await handleUpdateNote({
        ...existingInbox,
        updatedAt: now,
        todos: [item, ...existingInbox.todos],
      });
    } else {
      await handleSaveNote({
        id: 'thoughtos-quick-tasks',
        createdAt: now,
        updatedAt: now,
        title: 'Quick Action Queue',
        kind: 'todo',
        category: 'personal',
        summary: 'Actions added directly from the To-Do queue.',
        keyPoints: [],
        rawTranscript: text,
        englishTranslation: text,
        detectedLanguage: 'English',
        speechLangCode: settings.defaultLanguage,
        todos: [item],
        tags: ['quick-task'],
        hasAudio: false,
        needsReview: false,
        starred: false,
        engineUsed: 'manual',
      });
    }
    showToast('Added to Action Queue');
  };

  const handleToggleWake = () => {
    if (!settings.wakeWordEnabled && !isSpeechSupported()) {
      showToast('Use Chrome, Edge, or Safari for live wake words — or click the Dynamic Island!');
      return;
    }
    const next = !settings.wakeWordEnabled;
    updateSettings({ ...settings, wakeWordEnabled: next });
    showToast(
      next
        ? 'Armed: say "Suno", "Hey Suno", or "Arey Suno"'
        : 'Wake-word listener paused'
    );
  };

  const handleInstallPWA = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      showToast('ThoughtOS installed!');
      setInstallPrompt(null);
    }
  };

  const allTodos = useMemo(() => {
    const flat: Array<{ todo: TodoItem; note: CaptureNote }> = [];
    for (const n of notes) {
      for (const t of n.todos) flat.push({ todo: t, note: n });
    }
    const q = searchQuery.trim().toLowerCase();
    return flat
      .filter(({ todo, note }) => {
        if (!q) return true;
        return (
          todo.text.toLowerCase().includes(q) ||
          note.title.toLowerCase().includes(q) ||
          note.tags.some((tg) => tg.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.todo.completed !== b.todo.completed) return a.todo.completed ? 1 : -1;
        const pOrder = { high: 0, medium: 1, low: 2 };
        if (pOrder[a.todo.priority] !== pOrder[b.todo.priority]) {
          return pOrder[a.todo.priority] - pOrder[b.todo.priority];
        }
        return b.todo.createdAt - a.todo.createdAt;
      });
  }, [notes, searchQuery]);

  const openTodosCount = allTodos.filter((x) => !x.todo.completed).length;
  const reviewCount = notes.filter((n) => n.needsReview).length;
  const ideasCount = notes.filter((n) => n.kind === 'idea' || n.kind === 'mixed').length;

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (activeTab === 'ideas' && n.kind !== 'idea' && n.kind !== 'mixed') return false;
      if (activeTab === 'review' && !n.needsReview && !n.starred) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.englishTranslation.toLowerCase().includes(q) ||
        n.rawTranscript.toLowerCase().includes(q) ||
        n.detectedLanguage.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) ||
        n.todos.some((t) => t.text.toLowerCase().includes(q))
      );
    });
  }, [notes, activeTab, categoryFilter, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) || null,
    [notes, selectedNoteId]
  );

  const openTodos = allTodos.filter((x) => !x.todo.completed);
  const doneTodos = allTodos.filter((x) => x.todo.completed);
  const wakeArmed = settings.wakeWordEnabled && wakeStatusText === 'listening';

  return (
    <div className="app-shell">
      {/* Top-Center Hardware Dynamic Island Listener */}
      <DynamicIsland
        isOpen={islandOpen}
        wakeArmed={wakeArmed}
        matchedTrigger={matchedTrigger}
        initialText={captureInitialText}
        settings={settings}
        onOpenManual={() => triggerIsland('')}
        onClose={() => {
          setIslandOpen(false);
          setCaptureInitialText('');
          setMatchedTrigger('');
        }}
        onSaveNote={handleSaveNote}
        onOpenNote={(n) => setSelectedNoteId(n.id)}
      />

      {/* Minimal Header (center kept clean for Dynamic Island) */}
      <header className={`app-header ${scrolled ? 'scrolled' : ''}`}>
        <div className="brand">
          <img src="./icon-192.png" alt="ThoughtOS logo" className="brand-icon" />
          <div>
            <div className="brand-name">ThoughtOS</div>
            <div className="brand-sub">Voice Brain · Local</div>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`wake-pill ${wakeArmed ? 'active' : ''}`}
            onClick={handleToggleWake}
            title='Toggle hands-free triggers: "Suno", "Hey Suno", "Arey Suno"'
          >
            <span className="wake-dot" />
            <span className="wake-label-desktop">
              {wakeArmed ? 'Wake Armed' : 'Arm Wake'}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setShareOpen(true)}
            title="Install PWA & Mobile Wake-Word Guide"
            aria-label="Install app and mobile setup guide"
          >
            <Smartphone size={17} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() =>
              updateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            title="Switch Obsidian Dark / Daylight Light theme"
            aria-label="Toggle color theme"
          >
            {settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="Settings & AI Engines"
            aria-label="Open settings"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Hero HUD Header */}
      <section className="hero-strip">
        <div className="hero-copy">
          <h1>Say it once. ThoughtOS handles the rest.</h1>
          <p>
            Summon the Dynamic Island in English, Hindi, or any language. Your original audio stays locked locally while ThoughtOS translates, cleans, and builds your action list.
          </p>
        </div>
        <div className="hero-telemetry">
          <span className="telemetry-chip">
            <strong>{openTodosCount}</strong>&nbsp;open
          </span>
          <span className="telemetry-chip">
            <strong>{ideasCount}</strong>&nbsp;ideas
          </span>
          <span className="telemetry-chip live">
            {wakeArmed ? 'MIC ARMED' : 'ON-DEVICE · FREE'}
          </span>
        </div>
      </section>

      {/* Interactive Trigger Words Bar */}
      <div className="quick-try-bar">
        <div className="quick-try-text">
          <Sparkles size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <span><strong>Wake triggers:</strong></span>
          <button
            type="button"
            className="trigger-pill"
            onClick={() => triggerIsland('Suno')}
            title="Simulate 'Suno' trigger"
          >
            &ldquo;Suno&rdquo;
          </button>
          <button
            type="button"
            className="trigger-pill"
            onClick={() => triggerIsland('Hey Suno')}
            title="Simulate 'Hey Suno' trigger"
          >
            &ldquo;Hey Suno&rdquo;
          </button>
          <button
            type="button"
            className="trigger-pill amber"
            onClick={() => triggerIsland('Arey Suno')}
            title="Simulate 'Arey Suno' trigger"
          >
            &ldquo;Arey Suno&rdquo;
          </button>
          <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            (tap any pill to test Dynamic Island)
          </span>
        </div>
        <div className="quick-try-actions">
          <button
            type="button"
            className="btn-pill btn-soft"
            style={{ height: 32, fontSize: '0.8rem' }}
            onClick={handleToggleWake}
          >
            <Mic size={14} /> {wakeArmed ? 'Disarm mic' : 'Enable live wake'}
          </button>
        </div>
      </div>

      {/* Navigation Tabs + Search */}
      <div className="controls-row">
        <nav className="nav-tabs" aria-label="ThoughtOS views">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            <LayoutGrid size={15} />
            Stream
            <span className="tab-count">{notes.length}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'todos' ? 'active' : ''}`}
            onClick={() => setActiveTab('todos')}
          >
            <CheckSquare size={15} />
            Actions
            <span className="tab-count">{openTodosCount}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'ideas' ? 'active' : ''}`}
            onClick={() => setActiveTab('ideas')}
          >
            <Lightbulb size={15} />
            Ideas
            <span className="tab-count">{ideasCount}</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'review' ? 'active' : ''}`}
            onClick={() => setActiveTab('review')}
          >
            <Volume2 size={15} />
            Verify
            {reviewCount > 0 && <span className="tab-count">{reviewCount}</span>}
          </button>
        </nav>

        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            className="search-input"
            placeholder="Search thoughts, Hindi, #tags…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search thoughts and actions"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Chips */}
      {activeTab !== 'todos' && (
        <div className="filter-chips" role="group" aria-label="Filter by topic">
          <button
            type="button"
            className={`chip ${categoryFilter === 'all' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('all')}
          >
            All topics
          </button>
          {(Object.entries(CATEGORY_META) as Array<[CategoryId, { label: string; color: string }]>).map(
            ([id, meta]) => (
              <button
                key={id}
                type="button"
                className={`chip ${categoryFilter === id ? 'active' : ''}`}
                onClick={() => setCategoryFilter(categoryFilter === id ? 'all' : id)}
              >
                <span className="cat-dot" style={{ background: meta.color }} />
                {meta.label}
              </button>
            )
          )}
        </div>
      )}

      {/* ACTIONS / TO-DO VIEW */}
      {activeTab === 'todos' ? (
        <main className="todo-workspace">
          <form className="quick-add-todo" onSubmit={handleQuickAddTodo}>
            <Plus size={18} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
            <input
              type="text"
              placeholder='Add an action manually — or say "Arey Suno" to speak one…'
              value={quickTodoText}
              onChange={(e) => setQuickTodoText(e.target.value)}
            />
            <button type="submit" className="btn-pill btn-primary" disabled={!quickTodoText.trim()}>
              Add action
            </button>
          </form>

          {openTodos.length === 0 && doneTodos.length === 0 ? (
            <div className="empty-state">
              <CheckSquare size={32} style={{ color: 'var(--accent-primary)' }} />
              <h3>Action queue clear</h3>
              <p>Say &ldquo;Suno&rdquo;, &ldquo;Hey Suno&rdquo;, or &ldquo;Arey Suno&rdquo; and ThoughtOS will extract tasks straight into this queue.</p>
              <button type="button" className="btn-pill btn-primary" onClick={() => triggerIsland('Suno')}>
                <Mic size={15} /> Speak a task
              </button>
            </div>
          ) : (
            <>
              {openTodos.length > 0 && (
                <section>
                  <div className="todo-group-title">
                    <span>Open Actions</span>
                    <span className="tab-count">{openTodos.length}</span>
                  </div>
                  <div className="todo-list">
                    {openTodos.map(({ todo, note }) => (
                      <div key={todo.id} className="todo-item">
                        <button
                          type="button"
                          className="todo-checkbox"
                          onClick={() => handleToggleNoteTodo(note, todo.id)}
                          aria-label={`Complete "${todo.text}"`}
                        />
                        <div className="todo-body">
                          <div className="todo-text">{todo.text}</div>
                          <div className="todo-sub">
                            <span className={`priority-pill priority-${todo.priority}`}>
                              {todo.priority}
                            </span>
                            {todo.dueLabel && <span>{todo.dueLabel}</span>}
                            <button
                              type="button"
                              className="source-link-btn"
                              onClick={() => setSelectedNoteId(note.id)}
                              title="Open original voice context & audio"
                            >
                              <Volume2 size={12} />
                              {note.title}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {doneTodos.length > 0 && (
                <section>
                  <div className="todo-group-title">
                    <span>Completed</span>
                    <span className="tab-count">{doneTodos.length}</span>
                  </div>
                  <div className="todo-list">
                    {doneTodos.map(({ todo, note }) => (
                      <div key={todo.id} className="todo-item done">
                        <button
                          type="button"
                          className="todo-checkbox checked"
                          onClick={() => handleToggleNoteTodo(note, todo.id)}
                          aria-label={`Reopen "${todo.text}"`}
                        >
                          <Check size={14} strokeWidth={3} />
                        </button>
                        <div className="todo-body">
                          <div className="todo-text">{todo.text}</div>
                          <div className="todo-sub">
                            <button
                              type="button"
                              className="source-link-btn"
                              style={{ background: 'var(--bg-surface-warm)', color: 'var(--ink-secondary)' }}
                              onClick={() => setSelectedNoteId(note.id)}
                            >
                              {note.title}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      ) : (
        /* STREAM / IDEAS / VERIFY CARDS */
        <main>
          {filteredNotes.length === 0 ? (
            <div className="empty-state">
              <ArcReactorIcon size={52} active />
              <h3>
                {searchQuery || categoryFilter !== 'all'
                  ? 'No matching thoughts'
                  : 'ThoughtOS is standing by'}
              </h3>
              <p>
                {searchQuery || categoryFilter !== 'all'
                  ? 'Try clearing your search or switching topics.'
                  : 'Click the Dynamic Island above, press Space, or say "Arey Suno" to capture your first thought.'}
              </p>
              {searchQuery || categoryFilter !== 'all' ? (
                <button
                  type="button"
                  className="btn-pill btn-secondary"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                >
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn-pill btn-primary" onClick={() => triggerIsland('Suno')}>
                  <Mic size={15} /> Summon listener
                </button>
              )}
            </div>
          ) : (
            <div className="notes-grid">
              {filteredNotes.map((note, idx) => {
                const cat = CATEGORY_META[note.category];
                const doneCount = note.todos.filter((t) => t.completed).length;
                return (
                  <article
                    key={note.id}
                    className="note-card"
                    style={{ animationDelay: `${Math.min(idx * 45, 220)}ms` }}
                    onClick={() => setSelectedNoteId(note.id)}
                  >
                    <div className="note-card-top">
                      <div className="note-meta-left">
                        <span className="badge-lang">
                          {note.detectedLanguage === 'English' ? 'EN' : `${note.detectedLanguage}→EN`}
                        </span>
                        <span className="badge-cat">
                          <span className="cat-dot" style={{ background: cat.color }} />
                          {cat.label}
                        </span>
                        {note.needsReview && (
                          <span className="badge-review" title="Tap to verify audio & transcript">
                            <AlertCircle size={11} /> Verify
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={`note-star-btn ${note.starred ? 'starred' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUpdateNote({ ...note, starred: !note.starred, updatedAt: Date.now() });
                        }}
                        aria-label={note.starred ? 'Unstar' : 'Star'}
                      >
                        <Star size={16} fill={note.starred ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <h2 className="note-title">{note.title}</h2>
                    <p className="note-summary">{note.summary}</p>

                    {note.detectedLanguage !== 'English' && note.rawTranscript && (
                      <p className="note-original-peek">&ldquo;{note.rawTranscript}&rdquo;</p>
                    )}

                    {note.todos.length > 0 && (
                      <div className="note-todos-preview">
                        {note.todos.slice(0, 2).map((t) => (
                          <div
                            key={t.id}
                            className={`mini-todo ${t.completed ? 'done' : ''}`}
                            onClick={(e) => handleToggleNoteTodo(note, t.id, e)}
                          >
                            <span className={`mini-check ${t.completed ? 'checked' : ''}`}>
                              {t.completed && <Check size={10} strokeWidth={3.2} />}
                            </span>
                            <span
                              style={{
                                flex: 1,
                                minWidth: 0,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {t.text}
                            </span>
                          </div>
                        ))}
                        {note.todos.length > 2 && (
                          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', paddingLeft: 25 }}>
                            +{note.todos.length - 2} more action{note.todos.length - 2 > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="note-card-footer">
                      <div className="note-footer-left">
                        {note.hasAudio ? (
                          <AudioPlayer
                            noteId={note.id}
                            title={note.title}
                            durationSec={note.audioDurationSec}
                            compact
                          />
                        ) : note.isSample ? (
                          <span className="badge-sample">Demo sample</span>
                        ) : null}
                        {note.todos.length > 0 && (
                          <span>
                            {doneCount}/{note.todos.length} done
                          </span>
                        )}
                      </div>
                      <span>{relativeTime(note.createdAt)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* Floating Jarvis Arc Reactor Trigger Orb (Bottom Right) */}
      <button
        type="button"
        className={`jarvis-orb-fab ${wakeArmed ? 'armed' : ''}`}
        onClick={() => triggerIsland('')}
        title='Summon ThoughtOS Dynamic Island (or press Space)'
        aria-label="Summon ThoughtOS voice listener"
      >
        <ArcReactorIcon size={42} active={wakeArmed} />
      </button>

      {/* Detail & Original Audio Verification Drawer */}
      <NoteDetailDrawer
        note={selectedNote}
        settings={settings}
        onClose={() => setSelectedNoteId(null)}
        onUpdate={handleUpdateNote}
        onDelete={handleDeleteNote}
        onToast={showToast}
      />

      {/* Settings & Engines Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        notes={notes}
        onClose={() => setSettingsOpen(false)}
        onChange={updateSettings}
        onImportNotes={async (imported) => {
          for (const item of imported) {
            if (item && item.id && item.title) await saveNote(item);
          }
          setNotes(await getAllNotes());
        }}
        onClearSamples={async () => {
          const samples = notes.filter((n) => n.isSample);
          for (const s of samples) await deleteNoteAndAudio(s.id);
          setNotes((prev) => prev.filter((n) => !n.isSample));
          showToast('Removed demo samples');
        }}
        onResetAll={async () => {
          await clearAllVaultData();
          markSeeded();
          setNotes([]);
          setSelectedNoteId(null);
          showToast('Cleared local vault');
        }}
        onToast={showToast}
      />

      {/* Mobile Wake-Word / PWA Install / Public Deploy Guide */}
      <ShareInstallModal
        isOpen={shareOpen}
        canInstallPWA={Boolean(installPrompt)}
        onInstallPWA={handleInstallPWA}
        onClose={() => setShareOpen(false)}
        onToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Sparkles size={14} style={{ color: '#38BDF8' }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
