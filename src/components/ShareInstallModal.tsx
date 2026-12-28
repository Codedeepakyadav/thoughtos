import React from 'react';
import { Globe, Smartphone, X, Zap, Download, Layers, Copy } from 'lucide-react';

interface ShareInstallModalProps {
  isOpen: boolean;
  canInstallPWA: boolean;
  onInstallPWA: () => Promise<void>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ShareInstallModal: React.FC<ShareInstallModalProps> = ({
  isOpen,
  canInstallPWA,
  onInstallPWA,
  onClose,
  onToast,
}) => {
  if (!isOpen) return null;

  const captureUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?capture=1` : '/?capture=1';

  const copyUrl = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    onToast(`Copied ${label}`);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Install, Mobile Wake-Word and Deploy Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2>Use Anywhere &amp; Go Public</h2>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 34, height: 34 }}
            onClick={onClose}
            aria-label="Close guide"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {canInstallPWA && (
            <div
              className="setting-row"
              style={{
                background: 'var(--accent-primary-soft)',
                border: '1px solid color-mix(in srgb, var(--accent-primary) 24%, transparent)',
              }}
            >
              <div className="setting-row-info">
                <strong style={{ color: 'var(--accent-primary-soft-ink)' }}>
                  Install ThoughtOS as an App
                </strong>
                <span>Launch full-screen with offline support on desktop or mobile.</span>
              </div>
              <button type="button" className="btn-pill btn-primary" onClick={onInstallPWA}>
                <Download size={15} /> Install
              </button>
            </div>
          )}

          <div className="guide-card">
            <h3>
              <Smartphone size={17} style={{ color: 'var(--accent-primary)' }} />
              Instant &ldquo;ThoughtOS&rdquo; Launch on iPhone &amp; Android
            </h3>
            <p>
              iOS and Android browsers don&apos;t allow websites to listen for a wake word while your phone is locked (Apple reserves hardware always-on wake words exclusively for Siri). Here&apos;s how to get near-instant capture:
            </p>
            <ul>
              <li>
                <strong>iPhone (Action Button / Back Tap):</strong> Create a 1-step Apple Shortcut using{' '}
                <em>Open URL</em> → <span className="code-inline">{captureUrl}</span> and trigger it via double Back Tap or Action Button.
              </li>
              <li>
                <strong>Android (Home Screen Shortcut):</strong> Install ThoughtOS as a PWA, then long-press the icon to jump straight into the Dynamic Island listener.
              </li>
              <li>
                <strong>In-App Hands-Free:</strong> Toggle <strong>Arm Wake</strong> in the top bar while ThoughtOS is open — say &ldquo;Suno&rdquo;, &ldquo;Hey Suno&rdquo;, or &ldquo;Arey Suno&rdquo; anytime!
              </li>
            </ul>
            <div style={{ marginTop: 6 }}>
              <button
                type="button"
                className="btn-pill btn-secondary"
                style={{ height: 32, fontSize: '0.8rem' }}
                onClick={() => copyUrl(captureUrl, 'direct capture link')}
              >
                <Copy size={13} /> Copy direct capture URL
              </button>
            </div>
          </div>

          <div className="guide-card">
            <h3>
              <Zap size={17} style={{ color: 'var(--accent-teal)' }} />
              Keyboard Shortcuts
            </h3>
            <ul>
              <li>
                <span className="code-inline">Space</span> — Tap anywhere outside inputs to start listening instantly.
              </li>
              <li>
                <span className="code-inline">Ctrl / Cmd + Shift + S</span> — Trigger Suno popup from anywhere in the app.
              </li>
              <li>
                <span className="code-inline">Esc</span> — Close popup or verification drawer.
              </li>
            </ul>
          </div>

          <div className="guide-card">
            <h3>
              <Globe size={17} style={{ color: 'var(--accent-cobalt)' }} />
              Deploy Publicly for Free
            </h3>
            <p>
              This project is a static, zero-backend Vite React PWA. Push the folder to GitHub and deploy free with HTTPS (required for microphone &amp; PWA install) on{' '}
              <strong>Vercel</strong>, <strong>Netlify</strong>, or <strong>Cloudflare Pages</strong> using build command{' '}
              <span className="code-inline">npm run build</span> and output directory{' '}
              <span className="code-inline">dist</span>.
            </p>
          </div>

          <div className="guide-card">
            <h3>
              <Layers size={17} style={{ color: 'var(--accent-amber)' }} />
              Wrap as Native Android / iOS App
            </h3>
            <p>
              Ready for Play Store / App Store? A <span className="code-inline">capacitor.config.ts</span> template is included in the repo. Add Capacitor + a foreground/on-device wake-word plugin (such as Porcupine or Vosk on Android) and local Whisper on-device model to ship native apps from this exact UI.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
