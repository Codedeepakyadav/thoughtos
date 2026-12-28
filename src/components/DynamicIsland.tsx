import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Type,
  X,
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
import { ArcReactorIcon } from './ArcReactorIcon';

interface DynamicIslandProps {
  isOpen: boolean;
  wakeArmed: boolean;
  matchedTrigger?: string;
  initialText?: string;
  settings: AppSettings;
  onOpenManual: () => void;
  onClose: () => void;
  onSaveNote: (note: CaptureNote) => Promise<void>;
  onOpenNote: (note: CaptureNote) => void;
}

type IslandPhase = 'listening' | 'typing' | 'processing' | 'saved';

const EQ_MULTIPLIERS = [0.42, 0.72, 0.94, 0.65, 1.0, 0.78, 0.92, 0.62, 0.38];

export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  isOpen,
  wakeArmed,
  matchedTrigger = '',
  initialText = '',
  settings,
  onOpenManual,
  onClose,
  onSaveNote,
  onOpenNote,
}) => {
  const [phase, setPhase] = useState<IslandPhase>('listening');
  const [langCode, setLangCode] = useState(settings.defaultLanguage);
  const [finalTranscript, setFinalTranscript] = useState(initialText);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [manualText, setManualText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0.1);
  const [silencePct, setSilencePct] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNote, setSavedNote] = useState<CaptureNote | null>(null);
  const [statusMessage, setStatusMessage] = useState('Synthesizing thought & extracting actions…');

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
  const startTimeRef = useRef<number>(0);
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
          ? 'Translating & structuring with your AI core…'
          : 'Translating to English & structuring actions locally…'
      );

      const useLang = langOverride || langCode;
      const combined = (textOverride ?? `${finalRef.current} ${interimRef.current}`).trim();
      const durationSec = Math.max(1, Math.round((Date.now() - (startTimeRef.current || Date.now())) / 1000));

      if (!combined && !audioBlob) {
        isStoppingRef.current = false;
        setPhase('typing');
        setErrorMsg('No voice captured yet — type your thought below or trigger a multilingual demo.');
        return;
      }

      const transcriptToProcess =
        combined || 'Voice memo saved (no live transcript — replay audio to listen and refine).';

      const noteId = `tos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
          ? 'Audio saved without live captions. Play back to double-check and refine.'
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

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone API unavailable.');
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
            const boosted = Math.min(1, avg * 3.0);
            setLevel(Math.max(0.08, boosted));

            const now = performance.now();
            if (now - lastSamplePush > 90) {
              waveformSamplesRef.current.push(Math.max(0.15, boosted));
              lastSamplePush = now;
            }

            if (
              settings.autoStopSeconds > 0 &&
              (finalRef.current.trim() || interimRef.current.trim())
            ) {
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
        const msg = err instanceof Error ? err.message : 'Microphone unavailable.';
        setErrorMsg(`Mic offline (${msg}) — type below or test a multilingual wake demo.`);
        setPhase('typing');
        return;
      }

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

        rec.onerror = () => {};

        rec.onend = () => {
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
        recognitionRef.current.stop();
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

  const demoPrefix = ['Arey Suno · ', 'Hey Suno · ', 'Suno · ', ''];

  return (
    <>
      {isOpen && (
        <div
          className="island-backdrop"
          onClick={() => {
            if (phase !== 'processing') handleCancel();
          }}
          aria-hidden="true"
        />
      )}

      <div className="island-anchor" role="region" aria-label="ThoughtOS Dynamic Island">
        {!isOpen ? (
          <button
            type="button"
            className={`dynamic-island compact ${wakeArmed ? 'wake-armed' : ''}`}
            onClick={onOpenManual}
            title="Click to summon ThoughtOS (or say Suno, Hey Suno, Arey Suno)"
            aria-label={wakeArmed ? 'ThoughtOS armed and listening for Suno' : 'Open ThoughtOS Dynamic Island listener'}
          >
            <div className="island-reactor-mini">
              <ArcReactorIcon size={28} active={wakeArmed} />
            </div>
            <div className="island-compact-label">
              <span className="island-status-word">
                {wakeArmed ? 'Listening' : 'ThoughtOS'}
              </span>
              <span className="island-trigger-hint">
                {wakeArmed ? 'Suno · Arey Suno' : 'Say "Suno"'}
              </span>
            </div>
            <div className={`island-mini-eq ${wakeArmed ? '' : 'paused'}`} aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
          </button>
        ) : (
          <div className="dynamic-island expanded" role="dialog" aria-modal="true" aria-label="ThoughtOS Voice Listener">
            {phase === 'processing' && <div className="island-scan-bar" />}

            {/* Top HUD Bar */}
            <div className="island-top-bar">
              <div
                className={`island-live-chip ${
                  phase === 'saved' ? 'emerald' : phase === 'typing' ? 'amber' : ''
                }`}
              >
                {phase === 'listening' && (
                  <>
                    <span className="island-live-dot" />
                    <span>
                      {matchedTrigger ? `"${matchedTrigger}" · Listening` : 'ThoughtOS · Listening'}
                    </span>
                  </>
                )}
                {phase === 'typing' && (
                  <>
                    <Type size={13} />
                    <span>{matchedTrigger ? `"${matchedTrigger}" · Command Input` : 'Command Input'}</span>
                  </>
                )}
                {phase === 'processing' && (
                  <>
                    <Loader2 size={13} className="spin" />
                    <span>Structuring Thought…</span>
                  </>
                )}
                {phase === 'saved' && (
                  <>
                    <CheckCircle2 size={13} />
                    <span>Thought Locked &amp; Structured</span>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                {(phase === 'listening' || phase === 'typing') && (
                  <select
                    className="island-lang-select"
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
                  className="island-close-btn"
                  onClick={handleCancel}
                  aria-label="Collapse Dynamic Island"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* LISTENING PHASE */}
            {phase === 'listening' && (
              <>
                <div className="island-hud-stage">
                  <div className="reactor-core-wrap">
                    <div
                      className="reactor-halo"
                      style={{ transform: `scale(${1 + level * 0.42})` }}
                    />
                    <ArcReactorIcon size={72} active level={level} />
                  </div>

                  <div className="island-eq-wide">
                    <div className="eq-bars-row" aria-hidden="true">
                      {EQ_MULTIPLIERS.map((m, i) => (
                        <div
                          key={i}
                          className="eq-bar"
                          style={{
                            transform: `scaleY(${Math.min(1, Math.max(0.18, level * m * 1.4))})`,
                          }}
                        />
                      ))}
                    </div>
                    <div className="island-hud-telemetry">
                      <span>REC · {formatDuration(elapsedSec)}</span>
                      <span>AUDIO SAVED LOCALLY</span>
                    </div>
                  </div>
                </div>

                {!isSpeechSupported() && (
                  <div className="island-notice">
                    <Sparkles size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      Audio is recording cleanly. Live streaming captions work best in Chrome, Edge, or Safari.
                    </span>
                  </div>
                )}

                <div className={`island-transcript-stream ${!finalTranscript && !interimTranscript ? 'empty' : ''}`}>
                  {finalTranscript || interimTranscript ? (
                    <span>
                      {finalTranscript} <span style={{ color: '#94A3B8' }}>{interimTranscript}</span>
                    </span>
                  ) : (
                    <>
                      <span>Speak naturally in English, Hindi, Hinglish, or any language…</span>
                      <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                        Original audio stays saved so you can always replay &amp; refine.
                      </span>
                    </>
                  )}
                </div>

                {silencePct > 2 && (
                  <div className="island-silence-track" title="Auto-saving after pause">
                    <div className="island-silence-fill" style={{ width: `${silencePct}%` }} />
                  </div>
                )}

                <div className="island-demo-row">
                  <span style={{ fontSize: '0.72rem', color: '#64748B' }}>Quick test:</span>
                  {DEMO_SCENARIOS.slice(0, 3).map((sc, i) => (
                    <button
                      key={sc.label}
                      type="button"
                      className="island-demo-chip"
                      onClick={() => runDemoScenario(sc.transcript, sc.langCode)}
                    >
                      {demoPrefix[i]}
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="island-footer">
                  <button
                    type="button"
                    className="island-btn island-btn-ghost"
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
                    <Type size={14} /> Type instead
                  </button>
                  <button
                    type="button"
                    className="island-btn island-btn-primary"
                    onClick={handleFinishRecording}
                  >
                    <Square size={12} fill="currentColor" />
                    Lock &amp; structure
                  </button>
                </div>
              </>
            )}

            {/* TYPING / NO-MIC FALLBACK PHASE */}
            {phase === 'typing' && (
              <>
                {errorMsg && (
                  <div className="island-notice">
                    <Mic size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{errorMsg}</span>
                  </div>
                )}
                <textarea
                  className="island-textarea"
                  placeholder='Speak or paste in any language — e.g. "Arey suno, kal evening landing page banana hai aur Rahul ko call karna zaroori hai"'
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  autoFocus
                />
                <div className="island-demo-row">
                  <span style={{ fontSize: '0.72rem', color: '#64748B' }}>Simulate trigger:</span>
                  {DEMO_SCENARIOS.map((sc, i) => (
                    <button
                      key={sc.label}
                      type="button"
                      className="island-demo-chip"
                      onClick={() => runDemoScenario(sc.transcript, sc.langCode)}
                    >
                      {demoPrefix[i]}
                      {sc.label}
                    </button>
                  ))}
                </div>
                <div className="island-footer">
                  <button
                    type="button"
                    className="island-btn island-btn-ghost"
                    onClick={() => startCapture(langCode)}
                  >
                    <Mic size={14} /> Retry mic
                  </button>
                  <button
                    type="button"
                    className="island-btn island-btn-primary"
                    disabled={!manualText.trim()}
                    onClick={() => finalizeAndProcess(manualText, null, langCode)}
                  >
                    <Sparkles size={14} /> Structure thought
                  </button>
                </div>
              </>
            )}

            {/* PROCESSING PHASE */}
            {phase === 'processing' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 4px 10px' }}>
                <ArcReactorIcon size={56} active level={0.65} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#F8FAFC' }}>
                    {statusMessage}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#94A3B8', marginTop: 3 }}>
                    Original audio &amp; verbatim transcript preserved locally.
                  </div>
                </div>
              </div>
            )}

            {/* SAVED CONFIRMATION PHASE */}
            {phase === 'saved' && savedNote && (
              <>
                <div className="island-saved-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge-lang" style={{ background: 'rgba(56,189,248,0.16)', color: '#7DD3FC' }}>
                      {savedNote.detectedLanguage} → EN
                    </span>
                    {savedNote.hasAudio && (
                      <span className="badge-lang" style={{ background: 'rgba(16,185,129,0.16)', color: '#6EE7B7' }}>
                        Audio · {formatDuration(savedNote.audioDurationSec || 0)}
                      </span>
                    )}
                  </div>
                  <h3>{savedNote.title}</h3>
                  <p style={{ fontSize: '0.86rem', color: '#CBD5E1', lineHeight: 1.48 }}>
                    {savedNote.summary}
                  </p>
                  {savedNote.todos.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: '#7DD3FC', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                        Extracted Actions ({savedNote.todos.length})
                      </span>
                      {savedNote.todos.map((t) => (
                        <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#E2E8F0' }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: t.priority === 'high' ? '#F87171' : '#F59E0B', flexShrink: 0 }} />
                          <span>
                            {t.text}
                            {t.dueLabel && <em style={{ color: '#94A3B8', marginLeft: 6 }}>· {t.dueLabel}</em>}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="island-footer">
                  <button
                    type="button"
                    className="island-btn island-btn-ghost"
                    onClick={() => startCapture(langCode)}
                  >
                    <RotateCcw size={13} /> Another
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="island-btn island-btn-ghost"
                      onClick={() => {
                        onClose();
                        onOpenNote(savedNote);
                      }}
                    >
                      Listen &amp; edit
                    </button>
                    <button type="button" className="island-btn island-btn-primary" onClick={onClose}>
                      Done <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
