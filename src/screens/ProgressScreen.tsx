import { useState } from 'react';
import {
  cohortSummary,
  EXERCISE_BY_ID,
  faultLabel,
  type SessionRecord,
  type UserProfile,
  type WeekSummary,
} from '../sdk';
import { WeeklyChart } from '../ui/components/WeeklyChart';
import { MarkArrow } from '../ui/components/Marks';

export function ProgressScreen({
  profile,
  profiles,
  sessions,
  allSessions,
  weekly,
  onSelectProfile,
  onOpenSummary,
  onOpenPhysio,
  onExport,
  onImportBackup,
  onAddTester,
}: {
  profile: UserProfile;
  profiles: UserProfile[];
  sessions: SessionRecord[];
  allSessions: SessionRecord[];
  weekly: WeekSummary;
  onSelectProfile: (id: string) => void;
  onOpenSummary: (session: SessionRecord) => void;
  onOpenPhysio: () => void;
  onExport: (kind: 'json' | 'csv') => void;
  onImportBackup: (rawJson: string) => Promise<{ profiles: number; sessions: number }>;
  onAddTester: (name: string) => void;
}) {
  const [newTester, setNewTester] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const cohort = cohortSummary(profiles, allSessions);
  const maxFault = Math.max(1, ...weekly.faultTotals.map((f) => f.count));
  const ordered = [...sessions].reverse();

  return (
    <section className="plate-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 'var(--sp-4)', marginBottom: 'var(--sp-6)' }}>
        <div>
          <span className="eyebrow">04 · Measurement log</span>
          <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-1)' }}>
            {profile.name}
          </h1>
          <p className="ash" style={{ fontSize: 'var(--text-sm)' }}>
            {profile.tag} · {profile.note}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
          <button type="button" className="btn-outline" onClick={() => onExport('json')}>
            Export JSON
          </button>
          <button type="button" className="btn-outline" onClick={() => onExport('csv')}>
            Export CSV
          </button>
          <label className="btn-secondary" style={{ cursor: 'pointer' }}>
            Restore JSON
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file
                  .text()
                  .then((raw) => onImportBackup(raw))
                  .then((r) => setImportNotice(`Restored ${r.profiles} profiles, ${r.sessions} sessions.`))
                  .catch((err) => setImportNotice(err instanceof Error ? err.message : 'Invalid backup JSON.'));
              }}
            />
          </label>
          <button type="button" className="btn-secondary" onClick={onOpenPhysio}>
            Ask coach
          </button>
        </div>
      </div>

      {importNotice && (
        <div className="alert-strip" style={{ marginBottom: 'var(--sp-4)' }}>
          <span>{importNotice}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-4)', padding: 'var(--sp-4) 0', borderTop: '1px solid var(--rule)', borderBottom: '1px solid var(--rule)', marginBottom: 'var(--sp-6)' }}>
        <div>
          <span className="eyebrow">Weekly accuracy</span>
          <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
            {weekly.accuracy}%
          </div>
          <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
            {weekly.deltaAccuracy >= 0 ? '+' : ''}
            {weekly.deltaAccuracy} pts vs prior week
          </span>
        </div>
        <div>
          <span className="eyebrow">Clean reps</span>
          <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
            {weekly.cleanReps}/{weekly.totalReps}
          </div>
          <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
            {weekly.sessions} sessions
          </span>
        </div>
        <div>
          <span className="eyebrow">
            Range gained {weekly.primaryExercise ? `· ${EXERCISE_BY_ID[weekly.primaryExercise].short}` : ''}
          </span>
          <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
            {weekly.romGain >= 0 ? '+' : ''}
            {weekly.romGain}°
          </div>
          <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
            Avg ROM {weekly.rom}°{weekly.byExercise.length > 1 ? ` · ${weekly.byExercise.length} movements` : ''}
          </span>
        </div>
        <div>
          <span className="eyebrow">Streak</span>
          <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
            {weekly.streak}d
          </div>
          <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
            Best rep {weekly.bestScore}/100
          </span>
        </div>
      </div>

      <section style={{ marginBottom: 'var(--sp-6)' }}>
        <span className="eyebrow">Seven-day trend</span>
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <WeeklyChart days={weekly.days} />
        </div>
      </section>

      <div className="asymmetric-grid" style={{ marginBottom: 'var(--sp-6)' }}>
        <section className="hairline-block">
          <span className="eyebrow">Fault frequency (7d)</span>
          {weekly.faultTotals.length === 0 ? (
            <p className="ash" style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--text-sm)' }}>
              No faults recorded this week.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
              {weekly.faultTotals.map((f) => (
                <div key={f.code} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 40px', gap: 'var(--sp-3)', alignItems: 'center', fontSize: 'var(--text-sm)' }}>
                  <span>{faultLabel(f.code)}</span>
                  <div style={{ height: 4, backgroundColor: 'var(--rule)' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(4, (f.count / maxFault) * 100)}%`,
                        backgroundColor: 'var(--signal)',
                      }}
                    />
                  </div>
                  <span className="numeral" style={{ textAlign: 'right' }}>
                    {f.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="hairline-block">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="eyebrow">Tester cohort ({cohort.length})</span>
            <button type="button" className="btn-secondary" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Cancel' : 'Add tester'}
            </button>
          </div>
          {showAdd && (
            <form
              style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTester.trim()) return;
                onAddTester(newTester.trim());
                setNewTester('');
                setShowAdd(false);
              }}
            >
              <input
                className="field-input"
                value={newTester}
                onChange={(e) => setNewTester(e.target.value)}
                placeholder="Tester name"
                aria-label="New tester name"
              />
              <button type="submit" className="btn-primary" disabled={!newTester.trim()}>
                Add
              </button>
            </form>
          )}
          <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
            {cohort.map((row) => (
              <button
                key={row.profile.id}
                type="button"
                className={`btn-outline ${row.profile.id === profile.id ? 'is-active' : ''}`}
                style={{ justifyContent: 'space-between' }}
                onClick={() => onSelectProfile(row.profile.id)}
              >
                <span>{row.profile.name}</span>
                <span className="numeral ash">
                  {row.sessions} sets · {row.accuracy}%
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="hairline-block">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 'var(--sp-3)' }}>
          <h2 className="eyebrow">Recorded sessions ({ordered.length})</h2>
        </div>

        {ordered.length === 0 ? (
          <p className="ash" style={{ fontSize: 'var(--text-sm)' }}>
            No sessions for {profile.name} yet. Run a set in Measure to log real rep plates.
          </p>
        ) : (
          ordered.map((s) => (
            <div key={s.id} className="log-row">
              <span className="numeral ash">{s.dateISO.slice(0, 10)}</span>
              <span>{EXERCISE_BY_ID[s.exerciseId].name}</span>
              <span className="numeral hide-sm">
                {s.goodReps}/{s.totalReps} clean
              </span>
              <span className="numeral">{Math.round(s.formAccuracyPct)}%</span>
              <span className="ash hide-sm">{s.dominantFault ? faultLabel(s.dominantFault) : 'Clean'}</span>
              <button
                type="button"
                className="btn-outline"
                aria-label="Inspect session plates"
                onClick={() => onOpenSummary(s)}
                style={{ justifyContent: 'center', minWidth: 44 }}
              >
                <MarkArrow size={14} />
              </button>
            </div>
          ))
        )}
      </section>
    </section>
  );
}
