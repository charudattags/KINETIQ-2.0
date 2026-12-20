import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { MotionTier, PhysioAgent } from '../../sdk';
import type { SkeletonStyle } from '../../ui/renderers/skeletonRenderer';
import { IconAlert, IconCheck, IconClose, IconDownload, IconSettings } from '../icons';
import { motionTransition, springDefault } from '../theme';

export interface StudioSettings {
  angles: boolean;
  modelQuality: 'full' | 'lite';
  skeletonStyle: SkeletonStyle;
  motionTier: MotionTier;
}

export function SettingsSheet({
  open,
  onClose,
  agent,
  settings,
  onSettings,
  onSaved,
  onRestoreBackup,
  onClearData,
}: {
  open: boolean;
  onClose: () => void;
  agent: PhysioAgent;
  settings: StudioSettings;
  onSettings: (patch: Partial<StudioSettings>) => void;
  onSaved: () => void;
  onRestoreBackup: (rawJson: string) => Promise<{ profiles: number; sessions: number }>;
  onClearData: () => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState(agent.llmSettings.apiKey);
  const [baseUrl, setBaseUrl] = useState(agent.llmSettings.baseUrl);
  const [model, setModel] = useState(agent.llmSettings.model);
  const [saved, setSaved] = useState(false);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setApiKey(agent.llmSettings.apiKey);
    setBaseUrl(agent.llmSettings.baseUrl);
    setModel(agent.llmSettings.model);
    setSaved(false);
    setBackupStatus(null);
    setConfirmClear(false);
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, agent, onClose]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const res = await onRestoreBackup(raw);
      setBackupStatus(`Restored ${res.profiles} profiles and ${res.sessions} sessions.`);
    } catch (err) {
      setBackupStatus(err instanceof Error ? err.message : 'Failed to parse backup file.');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" className="sheet-dismiss" aria-label="Close settings" onClick={onClose} />
          <motion.div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Studio settings"
            initial={{ y: 60, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.99 }}
            transition={motionTransition(springDefault)}
          >
            <div className="sheet-head">
              <div>
                <span className="eyebrow">
                  <IconSettings size={15} /> Studio setup
                </span>
                <h2 className="sheet-title">Tracking, data and agent</h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="icon-pill"
                onClick={onClose}
                aria-label="Close"
              >
                <IconClose size={17} />
              </button>
            </div>

            <section className="sheet-section">
              <h3>Pose tracking &amp; motion tier</h3>
              <p className="muted small">
                Full float16 maximizes 33-landmark precision. Motion tier drops automatically if frame rate falls below 24 FPS.
              </p>
              <div className="segmented small-seg" role="group" aria-label="Model quality">
                <button
                  type="button"
                  className={settings.modelQuality === 'full' ? 'is-active' : ''}
                  onClick={() => onSettings({ modelQuality: 'full' })}
                >
                  Full float16
                </button>
                <button
                  type="button"
                  className={settings.modelQuality === 'lite' ? 'is-active' : ''}
                  onClick={() => onSettings({ modelQuality: 'lite' })}
                >
                  Lite
                </button>
              </div>

              <div className="segmented small-seg" role="group" aria-label="Skeleton style">
                {(['clinical', 'precision', 'minimal'] as SkeletonStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    className={settings.skeletonStyle === style ? 'is-active' : ''}
                    onClick={() => onSettings({ skeletonStyle: style })}
                  >
                    {style}
                  </button>
                ))}
              </div>

              <div className="segmented small-seg" role="group" aria-label="Motion tier">
                {(['cinematic', 'balanced', 'minimal'] as MotionTier[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    className={settings.motionTier === tier ? 'is-active' : ''}
                    onClick={() => onSettings({ motionTier: tier })}
                  >
                    {tier}
                  </button>
                ))}
              </div>

              <label className="switch-row">
                <span>
                  <b>Joint angle readouts</b>
                  <em>Draw live degree labels at loaded joints.</em>
                </span>
                <input
                  type="checkbox"
                  checked={settings.angles}
                  onChange={(event) => onSettings({ angles: event.target.checked })}
                />
              </label>
            </section>

            <section className="sheet-section">
              <h3>Local backup &amp; reset</h3>
              <p className="muted small">
                Restore a previously exported MAREY JSON backup or wipe all IndexedDB profiles and sessions on this browser.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <label className="btn btn-tonal small-btn" style={{ cursor: 'pointer' }}>
                  <IconDownload size={15} /> Import JSON backup
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={(e) => void handleFile(e.target.files?.[0])}
                  />
                </label>
                {!confirmClear ? (
                  <button
                    type="button"
                    className="btn btn-ghost small-btn"
                    onClick={() => setConfirmClear(true)}
                  >
                    Clear local data
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary small-btn"
                    onClick={() => {
                      void onClearData().then(() => {
                        setConfirmClear(false);
                        setBackupStatus('Cleared all local profiles and sessions.');
                      });
                    }}
                  >
                    Confirm delete all local data
                  </button>
                )}
              </div>
              {backupStatus && <p className="small muted">{backupStatus}</p>}
            </section>

            <section className="sheet-section">
              <h3>Physio agent model</h3>
              <p className="muted small">
                Without a key the agent answers from the built-in offline clinical engine. Add an OpenAI-compatible key to enable optional online replies.
              </p>
              <label className="field">
                <span className="field-label">API key</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="sk-… (stored only in this browser)"
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span className="field-label">Base URL</span>
                <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Model</span>
                <input value={model} onChange={(event) => setModel(event.target.value)} />
              </label>
              <div className="sheet-note">
                <IconAlert size={14} />
                <span>
                  A browser key is visible to anyone using this device and to the model provider. Leave empty for strictly offline mode.
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  agent.saveLlm({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() });
                  setSaved(true);
                  onSaved();
                }}
              >
                {saved ? <IconCheck size={17} /> : <IconSettings size={17} />}
                {saved ? 'Saved to this browser' : 'Save agent settings'}
              </button>
            </section>

            <p className="muted tiny sheet-foot">
              All video frames and landmarks stay on-device. Nothing is uploaded unless you explicitly enter an external LLM key.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
