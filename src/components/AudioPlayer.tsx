import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play } from 'lucide-react';
import { getAudioBlob } from '../lib/storage';
import { formatDuration } from '../lib/voiceEngine';

interface AudioPlayerProps {
  noteId: string;
  title: string;
  durationSec?: number;
  waveform?: number[];
  compact?: boolean;
}

const SPEEDS = [1, 1.25, 1.5, 2];

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  noteId,
  title,
  durationSec = 0,
  waveform,
  compact = false,
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec);
  const [speedIdx, setSpeedIdx] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const bars = useMemo(() => {
    if (waveform && waveform.length >= 16) {
      return waveform.slice(0, 38);
    }
    // Stable pseudo-waveform derived from noteId
    let seed = 0;
    for (let i = 0; i < noteId.length; i++) seed = (seed * 31 + noteId.charCodeAt(i)) % 997;
    return Array.from({ length: 34 }, (_, i) => {
      const v = Math.abs(Math.sin((seed + i * 1.7) * 0.63)) * 0.7 + 0.22;
      return Math.min(1, v);
    });
  }, [noteId, waveform]);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    getAudioBlob(noteId).then((blob) => {
      if (!active || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [noteId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = SPEEDS[speedIdx];
  }, [speedIdx, url]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !url) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSpeedIdx((i) => (i + 1) % SPEEDS.length);
  };

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'suno-audio';
    a.download = `${safeName}.webm`;
    a.click();
  };

  if (compact) {
    return (
      <>
        {url && (
          <audio
            ref={audioRef}
            src={url}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setCurrentTime(0);
            }}
            onLoadedMetadata={(e) => {
              const d = (e.target as HTMLAudioElement).duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
          />
        )}
        <button
          type="button"
          className="mini-play-btn"
          onClick={togglePlay}
          title={playing ? 'Pause recording' : 'Play original recording'}
          aria-label={playing ? 'Pause recording' : 'Play original recording'}
        >
          {playing ? <Pause size={11} /> : <Play size={11} />}
          <span>{formatDuration(duration || durationSec)}</span>
        </button>
      </>
    );
  }

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="audio-player-card">
      {url && (
        <audio
          ref={audioRef}
          src={url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          onTimeUpdate={(e) => setCurrentTime((e.target as HTMLAudioElement).currentTime)}
          onLoadedMetadata={(e) => {
            const d = (e.target as HTMLAudioElement).duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
        />
      )}
      <button
        type="button"
        className="play-circle-btn"
        onClick={togglePlay}
        disabled={!url}
        aria-label={playing ? 'Pause original audio' : 'Play original audio'}
      >
        {playing ? <Pause size={19} /> : <Play size={19} style={{ marginLeft: 2 }} />}
      </button>

      <div
        className="waveform-track"
        onClick={handleSeek}
        role="slider"
        aria-label="Audio progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
      >
        {bars.map((amp, i) => {
          const played = i / bars.length <= progress;
          return (
            <div
              key={i}
              className={`wf-bar ${played ? 'played' : ''}`}
              style={{ height: `${Math.max(20, Math.round(amp * 100))}%` }}
            />
          );
        })}
      </div>

      <div className="player-controls-right">
        <span className="timer-mono" style={{ fontSize: '0.78rem' }}>
          {formatDuration(currentTime)} / {formatDuration(duration || durationSec)}
        </span>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          <button type="button" className="speed-btn" onClick={cycleSpeed} title="Playback speed">
            {SPEEDS[speedIdx]}x
          </button>
          <button
            type="button"
            className="speed-btn"
            onClick={handleDownload}
            title="Download original audio"
            aria-label="Download original audio"
          >
            <Download size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
