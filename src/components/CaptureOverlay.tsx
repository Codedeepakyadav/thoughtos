import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Type,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import type { AppSettings, CaptureNote } from '../types';
import { LANGUAGE_OPTIONS } from '../types';
import { playCancelChime, playSavedChime } from '../lib/sound';
import { processTranscript } from '../lib/structurer';
import { saveAudioBlob } from '../lib/storage';
import {
  DEMO_SCENARIOS,
  formatDuration,
  getSpeechRecognitionCtor,
  isSpeechSupported,
  pickRecorderMimeType,
  type SpeechRecognitionLike,
} from '../lib/voiceEngine';

interface CaptureOverlayProps {
  isOpen: boolean;
  initialText?: string;
  triggeredByWake?: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSaveNote: (note: CaptureNote) => Promise<void>;
  onOpenNote: (note: CaptureNote) => void;
}

type CapturePhase = 'listening' | 'typing' | 'processing' | 'saved' | 'error';

export const CaptureOverlay: React.FC<CaptureOverlayProps> = ({
  isOpen,
  initialText = '',
  triggeredByWake = false,
  settings,
  onClose,
  onSaveNote,
  onOpenNote,
}) => {
  const [phase, setPhase] = useState<CapturePhase>('listening');
  const [langCode, setLangCode] = useState(settings.defaultLanguage);
  const [finalTranscript, setFinalTranscript] = useState(initialText);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [manualText, setManualText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0.08);
  const [silencePct, setSilencePct] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNote, setSavedNote] = useState<CaptureNote | null>(null);
  const [statusMessage, setStatusMessage] = useState('Transcribing & translating to English…');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const waveformSamplesRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const finalRef = useRef(initialText);
  const interimRef = useRef('');
  const startTimeRef = useRef<number>(Date.now());
  const isStoppingRef = useRef(false);

  const stopHardware = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const finalizeAndProcess = useCallback(
    async (textOverride?: string, audioBlob?: Blob | null, langOverride?: string) => {
      if (isStoppingRef.current) return;
      isStoppingRef.current = true;
      setPhase('processing');
      setStatusMessage(
        settings.aiEngine === 'gemini' || settings.aiEngine === 'groq' || settings.aiEngine === 'ollama'
          ? 'Translating & structuring with your AI engine…'
          : 'Structuring idea & extracting action items locally…'
      );

      const useLang = langOverride || langCode;
      const combined = (textOverride ?? `${finalRef.current} ${interimRef.current}`).trim();
      const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));

      if (!combined && !audioBlob) {
        isStoppingRef.current = false;
        setPhase('typing');
        setErrorMsg('Nothing heard yet — try speaking again, type below, or run a quick multilingual demo.');
        return;
      }

      const transcriptToProcess =
        combined || 'Voice memo saved (no speech text captured — play audio below to listen and type).';

      const noteId = `suno-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let hasAudio = false;
      if (audioBlob && audioBlob.size > 0) {
        try {
          await saveAudioBlob(noteId, audioBlob);
          hasAudio = true;
        } catch {
          hasAudio = false;
        }
      }

      const structured = await processTranscript(
        transcriptToProcess,
        useLang,
        settings,
        textOverride && !audioBlob ? 'manual' : undefined
      );

      // Compact waveform down to 36 bars
      const rawSamples = waveformSamplesRef.current;
      let waveform: number[] | undefined;
      if (rawSamples.length > 0) {
        const target = 36;
        waveform = Array.from({ length: target }, (_, i) => {
          const idx = Math.floor((i / target) * rawSamples.length);
          return Math.min(1, Math.max(0.16, rawSamples[idx] || 0.2));
        });
      }

      const note: CaptureNote = {
        id: noteId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        title: structured.title,
        kind: structured.kind,
        category: structured.category,
        summary: structured.summary,
        keyPoints: structured.keyPoints,
        rawTranscript: transcriptToProcess,
        englishTranslation: structured.englishTranslation,
        detectedLanguage: structured.detectedLanguage,
        speechLangCode: useLang,
        todos: structured.todos,
        tags: structured.tags,
        audioDurationSec: hasAudio ? durationSec : undefined,
        hasAudio,
        waveform,
        needsReview: !combined ? true : structured.needsReview,
        reviewReason: !combined
          ? 'Audio was saved safely without live transcript. Play back and add your note anytime.'
          : structured.reviewReason,
        starred: false,
        engineUsed: structured.engineUsed,
      };

      await onSaveNote(note);
      if (settings.playChimes) playSavedChime();
      setSavedNote(note);
      setPhase('saved');
      isStoppingRef.current = false;
    },
    [langCode, onSaveNote, settings]
  );

  const handleFinishRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    stopHardware();
    if (rec && rec.state !== 'inactive') {
      rec.onstop = () => {
        const mime = rec.mimeType || 'audio/webm';
        const blob = audioChunksRef.current.length
          ? new Blob(audioChunksRef.current, { type: mime })
          : null;
        mediaRecorderRef.current = null;
        finalizeAndProcess(undefined, blob);
      };
      try {
        rec.stop();
      } catch {
        mediaRecorderRef.current = null;
        finalizeAndProcess(undefined, null);
      }
    } else {
      finalizeAndProcess(undefined, null);
    }
  }, [finalizeAndProcess, stopHardware]);

  const startCapture = useCallback(
    async (selectedLang: string) => {
      stopHardware();
      isStoppingRef.current = false;
      audioChunksRef.current = [];
      waveformSamplesRef.current = [];
      silenceStartRef.current = null;
      setSilencePct(0);
      setErrorMsg('');
      setElapsedSec(0);
      setInterimTranscript('');
      interimRef.current = '';
      finalRef.current = initialText;
      setFinalTranscript(initialText);
      setPhase('listening');
      startTimeRef.current = Date.now();

      // 1. Acquire microphone for real saved audio + reactive waveform
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone API unavailable in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        streamRef.current = stream;

        const mimeType = pickRecorderMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.start(250);

        // Live audio analyser for energetic reactive orb
        const CtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (CtxCtor) {
          const ctx = new CtxCtor();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          let lastSamplePush = 0;

          const tick = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const avg = sum / data.length / 255;
            const boosted = Math.min(1, avg * 2.8);
            setLevel(Math.max(0.08, boosted));

            const now = performance.now();
            if (now - lastSamplePush > 90) {
              waveformSamplesRef.current.push(Math.max(0.15, boosted));
              lastSamplePush = now;
            }

            // Smart auto-stop silence detection (only after user has spoken something)
            if (settings.autoStopSeconds > 0 && (finalRef.current.trim() || interimRef.current.trim())) {
              if (boosted < 0.14) {
                if (!silenceStartRef.current) silenceStartRef.current = now;
                const silentSec = (now - silenceStartRef.current) / 1000;
                const pct = Math.min(100, (silentSec / settings.autoStopSeconds) * 100);
                setSilencePct(pct);
                if (silentSec >= settings.autoStopSeconds) {
                  handleFinishRecording();
                  return;
                }
              } else {
                silenceStartRef.current = null;
                setSilencePct(0);
              }
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }

        timerRef.current = window.setInterval(() => {
          setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }, 250);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Microphone access was blocked or unavailable.';
        setErrorMsg(
          `Mic unavailable (${msg}). You can type below or click a multilingual demo to try Suno instantly.`
        );
        setPhase('typing');
        return;
      }

      // 2. Start live speech recognition in parallel (Chrome/Edge/Safari)
      const SpeechCtor = getSpeechRecognitionCtor();
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = selectedLang;
        rec.maxAlternatives = 1;

        rec.onresult = (event) => {
          let finalAdd = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const txt = res[0]?.transcript || '';
            if (res.isFinal) finalAdd += txt + ' ';
            else interim += txt;
          }
          if (finalAdd) {
            finalRef.current = (finalRef.current + ' ' + finalAdd).trim();
            setFinalTranscript(finalRef.current);
            silenceStartRef.current = null;
            setSilencePct(0);
          }
          interimRef.current = interim;
          setInterimTranscript(interim);
        };

        rec.onerror = () => {
          // Audio recording keeps going even if Speech API hiccups!
        };

        rec.onend = () => {
          // Restart softly if we're still listening
          if (recognitionRef.current === rec && !isStoppingRef.current) {
            try {
              rec.start();
            } catch {
              // ignore
            }
          }
        };

        recognitionRef.current = rec;
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    },
    [handleFinishRecording, initialText, settings.autoStopSeconds, stopHardware]
  );

  useEffect(() => {
    if (!isOpen) {
      stopHardware();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaRecorderRef.current = null;
      return;
    }
    setLangCode(settings.defaultLanguage);
    setSavedNote(null);
    setManualText('');
    startCapture(settings.defaultLanguage);

    return () => {
      stopHardware();
    };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCancel = () => {
    stopHardware();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (settings.playChimes) playCancelChime();
    onClose();
  };

  const handleLanguageChange = (newLang: string) => {
    setLangCode(newLang);
    if (phase === 'listening' && recognitionRef.current) {
      try {
        recognitionRef.current.lang = newLang;
        recognitionRef.current.stop(); // triggers clean restart in onend
      } catch {
        // ignore
      }
    }
  };

  const runDemoScenario = (transcript: string, demoLang: string) => {
    stopHardware();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    setLangCode(demoLang);
    finalizeAndProcess(transcript, null, demoLang);
  };

  if (!isOpen) return null;

  const haloScale = 1 + level * 0.45;
  const barMultipliers = [0.55, 0.9, 1.0, 0.78, 0.5];

  return (
    <div
      className="capture-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Suno Voice Capture"
      onClick={(e) => {
        if (e.target === e.currentTarget && phase !== 'processing') handleCancel();
      }}
    >
      <div className="capture-sheet">
        <div className="capture-header">
          <div className={`capture-state-badge ${phase === 'saved' ? 'teal' : ''}`}>
            {phase === 'listening' && (
              <>
                <Mic size={14} />
                <span>{triggeredByWake ? '"Suno" heard — Listening' : 'Listening…'}</span>
              </>
            )}
            {phase === 'typing' && (
              <>
                <Type size={14} />
                <span>Quick Type or Demo</span>
              </>
            )}
            {phase === 'processing' && (
              <>
                <Loader2 size={14} className="spin" />
                <span>Structuring…</span>
              </>
            )}
            {phase === 'saved' && (
              <>
                <CheckCircle2 size={14} />
                <span>Saved & structured!</span>
              </>
            )}
            {phase === 'error' && <span>Audio note</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {(phase === 'listening' || phase === 'typing') && (
              <select
                className="lang-select"
                value={langCode}
                onChange={(e) => handleLanguageChange(e.target.value)}
                aria-label="Spoken language"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="icon-btn"
              style={{ width: 34, height: 34 }}
              onClick={handleCancel}
              aria-label="Close capture popup"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* LISTENING VIEW */}
        {phase === 'listening' && (
          <>
            <div className="visualizer-stage">
              <div className="live-orb-wrap">
                <div className="live-orb-halo" style={{ transform: `scale(${haloScale})` }} />
                <div className="live-orb-core" style={{ transform: `scale(${1 + level * 0.1})` }}>
                  <div className="wave-bars">
                    {barMultipliers.map((mult, i) => (
                      <div
                        key={i}
                        className="wave-bar"
                        style={{
                          transform: `scaleY(${Math.min(1, Math.max(0.24, level * mult * 1.3))})`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <span className="timer-mono">{formatDuration(elapsedSec)} · Audio recording saved locally</span>
            </div>

            {!isSpeechSupported() && (
              <div className="info-banner cobalt">
                <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  This browser records your real audio directly. For live streaming captions, use Chrome, Edge, or Safari — or edit the transcript right after saving.
                </span>
              </div>
            )}

            <div className={`live-transcript-box ${!finalTranscript && !interimTranscript ? 'empty' : ''}`}>
              {finalTranscript || interimTranscript ? (
                <>
                  <span>{finalTranscript} </span>
                  <span className="interim-text">{interimTranscript}</span>
                </>
              ) : (
                <span>
                  Speak naturally in English, Hindi, Hinglish, or any language…
                  <br />
                  <small style={{ color: 'var(--ink-muted)' }}>
                    Original audio is always saved so you can listen & refine anytime.
                  </small>
                </span>
              )}
            </div>

            {silencePct > 2 && (
              <div className="silence-progress" title="Auto-saving after pause">
                <div className="silence-progress-fill" style={{ width: `${silencePct}%` }} />
              </div>
            )}

            <div className="demo-scenarios">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', alignSelf: 'center', marginRight: 2 }}>
                Or try:
              </span>
              {DEMO_SCENARIOS.slice(0, 3).map((sc) => (
                <button
                  key={sc.label}
                  type="button"
                  className="demo-chip"
                  onClick={() => runDemoScenario(sc.transcript, sc.langCode)}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="capture-footer">
              <button
                type="button"
                className="btn-pill btn-ghost"
                onClick={() => {
                  stopHardware();
                  if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                    try {
                      mediaRecorderRef.current.onstop = null;
                      mediaRecorderRef.current.stop();
                    } catch {
                      // ignore
                    }
                  }
                  setManualText(`${finalRef.current} ${interimRef.current}`.trim());
                  setPhase('typing');
                }}
              >
                <Type size={15} />
                Type instead
              </button>
              <button
                type="button"
                className="btn-pill btn-primary"
                onClick={handleFinishRecording}
              >
                <Square size={14} fill="currentColor" />
                Done & structure
              </button>
            </div>
          </>
        )}

        {/* TYPING / FALLBACK VIEW */}
        {phase === 'typing' && (
          <>
            {errorMsg && (
              <div className="info-banner">
                <Mic size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{errorMsg}</span>
              </div>
            )}
            <textarea
              className="manual-textarea"
              placeholder='Speak or paste in any language — e.g. "Suno kal subah Rahul ko deck bhejna hai aur ek landing page idea test karna hai"'
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              autoFocus
            />
            <div className="demo-scenarios">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', alignSelf: 'center', marginRight: 2 }}>
                Try sample:
              </span>
              {DEMO_SCENARIOS.map((sc) => (
                <button
                  key={sc.label}
                  type="button"
                  className="demo-chip"
                  onClick={() => runDemoScenario(sc.transcript, sc.langCode)}
                >
                  {sc.label}
                </button>
              ))}
            </div>
            <div className="capture-footer">
              <button
                type="button"
                className="btn-pill btn-secondary"
                onClick={() => startCapture(langCode)}
              >
                <Mic size={15} />
                Try mic again
              </button>
              <button
                type="button"
                className="btn-pill btn-primary"
                disabled={!manualText.trim()}
                onClick={() => finalizeAndProcess(manualText, null, langCode)}
              >
                <Sparkles size={15} />
                Structure idea
              </button>
            </div>
          </>
        )}

        {/* PROCESSING VIEW */}
        {phase === 'processing' && (
          <div className="visualizer-stage" style={{ padding: '36px 0' }}>
            <Loader2 size={38} className="spin" style={{ color: 'var(--accent-primary)' }} />
            <p style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{statusMessage}</p>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Original audio & verbatim words stay preserved.
            </p>
          </div>
        )}

        {/* SAVED PREVIEW VIEW */}
        {phase === 'saved' && savedNote && (
          <>
            <div className="saved-preview">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge-lang">
                  {savedNote.detectedLanguage} → EN
                </span>
                {savedNote.hasAudio && (
                  <span className="badge-sample" style={{ color: 'var(--accent-teal-ink)', background: 'var(--accent-teal-soft)' }}>
                    Audio saved ({formatDuration(savedNote.audioDurationSec || 0)})
                  </span>
                )}
              </div>
              <h3>{savedNote.title}</h3>
              <p style={{ fontSize: '0.91rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                {savedNote.summary}
              </p>
              {savedNote.todos.length > 0 && (
                <div className="saved-preview-todos">
                  <div className="section-label" style={{ marginBottom: 4 }}>
                    Extracted To-Dos ({savedNote.todos.length})
                  </div>
                  {savedNote.todos.map((t) => (
                    <div key={t.id} className="mini-todo">
                      <span className="mini-check" />
                      <span>
                        {t.text}
                        {t.dueLabel && (
                          <em style={{ color: 'var(--ink-muted)', marginLeft: 6, fontSize: '0.78rem' }}>
                            · {t.dueLabel}
                          </em>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="capture-footer">
              <button
                type="button"
                className="btn-pill btn-ghost"
                onClick={() => startCapture(langCode)}
              >
                <RotateCcw size={14} />
                Capture another
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-pill btn-secondary"
                  onClick={() => {
                    onClose();
                    onOpenNote(savedNote);
                  }}
                >
                  Listen & edit
                </button>
                <button type="button" className="btn-pill btn-primary" onClick={onClose}>
                  Done <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
