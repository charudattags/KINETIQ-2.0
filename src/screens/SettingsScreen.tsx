import { useState } from 'react';
import type { MotionTier, PhysioAgent } from '../sdk';
import type { SkeletonStyle } from '../ui/renderers/skeletonRenderer';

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

  return (
    <section className="plate-page">
      <span className="eyebrow">06 · System configuration</span>
      <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-1)', marginBottom: 'var(--sp-5)' }}>
        Setup &amp; Backup
      </h1>

      <div className="asymmetric-grid">
        <div style={{ display: 'grid', gap: 'var(--sp-6)' }}>
          <section className="hairline-block">
            <span className="eyebrow">Pose model &amp; overlay</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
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

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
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

            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', marginTop: 'var(--sp-4)', minHeight: 44 }}>
              <input
                type="checkbox"
                checked={settings.angles}
                onChange={(e) => onSettings({ angles: e.target.checked })}
              />
              <span>Show live protractor angle arcs</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', minHeight: 44 }}>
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
            <p className="ash" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--text-sm)' }}>
              Drops automatically below 24 FPS during live inference.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
              <label className="btn-outline" style={{ cursor: 'pointer' }}>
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
                      .then((res) => setBackupStatus(`Restored ${res.profiles} profiles and ${res.sessions} sessions.`))
                      .catch((err) => setBackupStatus(err instanceof Error ? err.message : 'Invalid backup JSON.'));
                  }}
                />
              </label>

              {!confirmClear ? (
                <button type="button" className="btn-secondary" onClick={() => setConfirmClear(true)}>
                  Clear all local data
                </button>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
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
                    Confirm wipe local data
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
            {backupStatus && <p className="ash" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--text-sm)' }}>{backupStatus}</p>}
          </section>
        </div>

        <section className="hairline-block">
          <span className="eyebrow">Optional external coaching LLM</span>
          <p className="ash" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--text-sm)' }}>
            Leave API key blank to run the built-in offline clinical engine exclusively on-device.
          </p>
          <div style={{ display: 'grid', gap: 'var(--sp-3)', marginTop: 'var(--sp-4)' }}>
            <label>
              <span className="eyebrow">API key</span>
              <input
                type="password"
                className="field-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-…"
                autoComplete="off"
              />
            </label>
            <label>
              <span className="eyebrow">Base URL</span>
              <input className="field-input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </label>
            <label>
              <span className="eyebrow">Model</span>
              <input className="field-input" value={model} onChange={(e) => setModel(e.target.value)} />
            </label>
            <div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  agent.saveLlm({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() });
                  setSaved(true);
                  onSaved();
                }}
              >
                {saved ? 'Saved locally' : 'Save LLM settings'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
