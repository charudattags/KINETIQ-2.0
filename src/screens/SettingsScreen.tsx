import { useState } from 'react';
import type { MotionTier, PhysioAgent } from '../sdk';
import type { SkeletonStyle } from '../ui/renderers/skeletonRenderer';
import { RollText } from '../ui/components/RollText';
import { plural } from '../ui/format';

export interface StudioSettings {
  angles: boolean;
  autoCalibrate: boolean;
  modelQuality: 'full' | 'lite';
  skeletonStyle: SkeletonStyle;
  motionTier: MotionTier;
}

export function SettingsScreen({
  agent,
  settings,
  onSettings,
  onSaved,
  onRestoreBackup,
  onClearData,
}: {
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
  const baseUrlValid = (() => {
    try {
      const parsed = new URL(baseUrl.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  })();

  return (
    <section className="plate-page">
      <span className="eyebrow">06 · System configuration</span>
      <h1 className="display u-text-title u-mt-1 u-mb-5">
        Setup &amp; Backup
      </h1>

      <div className="asymmetric-grid">
        <div className="u-grid u-gap-6">
          <section className="hairline-block">
            <span className="eyebrow">Pose model &amp; overlay</span>
            <div className="u-flex u-wrap u-gap-2 u-mt-3">
              {(['full', 'lite'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`btn-outline ${settings.modelQuality === q ? 'is-active' : ''}`}
                  onClick={() => onSettings({ modelQuality: q })}
                >
                  {q === 'full' ? 'Full float16' : 'Lite (CPU friendly)'}
                </button>
              ))}
            </div>

            <div className="u-flex u-wrap u-gap-2 u-mt-3">
              {(['clinical', 'precision', 'minimal'] as SkeletonStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`btn-outline ${settings.skeletonStyle === style ? 'is-active' : ''}`}
                  onClick={() => onSettings({ skeletonStyle: style })}
                >
                  {style}
                </button>
              ))}
            </div>

            <label className="u-flex u-items-center u-gap-3 u-mt-4 u-min-h-44px">
              <input
                type="checkbox"
                checked={settings.angles}
                onChange={(e) => onSettings({ angles: e.target.checked })}
              />
              <span>Show live protractor angle arcs</span>
            </label>

            <label className="u-flex u-items-center u-gap-3 u-min-h-44px">
              <input
                type="checkbox"
                checked={settings.autoCalibrate}
                onChange={(e) => onSettings({ autoCalibrate: e.target.checked })}
              />
              <span>Auto-calibrate webcam on start (1.4s baseline lock)</span>
            </label>
          </section>

          <section className="hairline-block">
            <span className="eyebrow">Motion tier</span>
            <p className="ash u-mt-2 u-text-sm">
              Drops automatically below 24 FPS during live inference.
            </p>
            <div className="u-flex u-wrap u-gap-2 u-mt-3">
              {(['cinematic', 'balanced', 'minimal'] as MotionTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  className={`btn-outline ${settings.motionTier === tier ? 'is-active' : ''}`}
                  onClick={() => onSettings({ motionTier: tier })}
                >
                  {tier}
                </button>
              ))}
            </div>
          </section>

          <section className="hairline-block">
            <span className="eyebrow">Local IndexedDB data</span>
            <div className="u-flex u-wrap u-gap-3 u-mt-3">
              <label className="btn-outline u-cursor-pointer">
                Import JSON backup
                <input
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void file
                      .text()
                      .then((raw) => onRestoreBackup(raw))
                      .then((res) => setBackupStatus(`Restored ${plural(res.profiles, 'profile')} and ${plural(res.sessions, 'session')}.`))
                      .catch((err) => setBackupStatus(err instanceof Error ? err.message : 'Invalid backup JSON.'));
                  }}
                />
              </label>

              {!confirmClear ? (
                <button type="button" className="btn-secondary" onClick={() => setConfirmClear(true)}>
                  Clear all local data
                </button>
              ) : (
                <div className="u-flex u-wrap u-gap-3 u-items-center">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      void onClearData().then(() => {
                        setConfirmClear(false);
                        setBackupStatus('Cleared all local profiles and sessions.');
                      });
                    }}
                  >
                    <RollText text="Confirm wipe local data" />
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
            {backupStatus && <p className="ash u-mt-2 u-text-sm">{backupStatus}</p>}
          </section>
        </div>

        <section className="hairline-block">
          <span className="eyebrow">Optional external coaching LLM</span>
          <p className="ash u-mt-2 u-text-sm">
            Leave API key blank to run the built-in offline clinical engine exclusively on-device.
          </p>
          <p className="ash u-mt-2 u-text-sm">
            When enabled, your question and session summary (name, exercise, reps, angles, fault codes) are sent to
            this endpoint. Video frames never leave this device. The key is stored locally in this browser.
          </p>
          <div className="u-grid u-gap-3 u-mt-4">
            <label>
              <span className="eyebrow">API key</span>
              <input
                type="password"
                className="field-input"
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setSaved(false);
                }}
                placeholder="sk-…"
                autoComplete="off"
              />
            </label>
            <label>
              <span className="eyebrow">Base URL</span>
              <input
                className="field-input"
                value={baseUrl}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <label>
              <span className="eyebrow">Model</span>
              <input
                className="field-input"
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            {!baseUrlValid && (
              <p className="ash u-text-sm" role="alert">
                Base URL must start with http:// or https://
              </p>
            )}
            <div>
              <button
                type="button"
                className="btn-primary"
                disabled={!baseUrlValid || !model.trim()}
                onClick={() => {
                  agent.saveLlm({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() });
                  setSaved(true);
                  onSaved();
                }}
              >
                <RollText text={saved ? 'Saved locally' : 'Save LLM settings'} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
