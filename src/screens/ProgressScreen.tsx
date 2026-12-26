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
import { RollText } from '../ui/components/RollText';
import { plural } from '../ui/format';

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
      <div className="u-flex u-justify-space-between u-items-flex-end u-wrap u-gap-4 u-mb-6">
        <div>
          <span className="eyebrow">04 · Measurement log</span>
          <h1 className="display u-text-title u-mt-1">
            {profile.name}
          </h1>
          <p className="ash u-text-sm">
            {profile.tag} · {profile.note}
          </p>
        </div>

        <div className="u-flex u-wrap u-gap-3 u-items-center">
          <button type="button" className="btn-outline" onClick={() => onExport('json')}>
            Export JSON
          </button>
          <button type="button" className="btn-outline" onClick={() => onExport('csv')}>
            Export CSV
          </button>
          <label className="btn-secondary u-cursor-pointer">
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
                  .then((r) => setImportNotice(`Restored ${plural(r.profiles, 'profile')}, ${plural(r.sessions, 'session')}.`))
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
        <div className="alert-strip u-mb-4">
          <span>{importNotice}</span>
        </div>
      )}

      <section className="ledger progress-ledger" aria-label="Seven day summary">
        <div className="ledger-row">
          <span className="ledger-key">Weekly accuracy</span>
          <span className="ledger-val">
            <span className="numeral ledger-num">{weekly.accuracy}%</span>
            <span className="ash ledger-note">
              {weekly.deltaAccuracy >= 0 ? '+' : ''}
              {weekly.deltaAccuracy} pts vs prior week
            </span>
          </span>
        </div>
        <div className="ledger-row">
          <span className="ledger-key">Clean reps</span>
          <span className="ledger-val">
            <span className="numeral ledger-num">
              {weekly.cleanReps}/{weekly.totalReps}
            </span>
            <span className="ash ledger-note">{plural(weekly.sessions, 'session')}</span>
          </span>
        </div>
        <div className="ledger-row">
          <span className="ledger-key">
            Range gained{weekly.primaryExercise ? ` · ${EXERCISE_BY_ID[weekly.primaryExercise].short}` : ''}
          </span>
          <span className="ledger-val">
            <span className="numeral ledger-num">
              {weekly.romGain >= 0 ? '+' : ''}
              {weekly.romGain}°
            </span>
            <span className="ash ledger-note">
              Avg ROM {weekly.rom}°
              {weekly.byExercise.length > 1 ? ` · ${weekly.byExercise.length} movements` : ''}
            </span>
          </span>
        </div>
        <div className="ledger-row">
          <span className="ledger-key">Streak</span>
          <span className="ledger-val">
            <span className="numeral ledger-num">{weekly.streak}d</span>
            <span className="ash ledger-note">Best rep {weekly.bestScore}/100</span>
          </span>
        </div>
      </section>

      <section className="u-mb-6">
        <span className="eyebrow">Seven-day trend</span>
        <div className="progress-chart">
          <WeeklyChart days={weekly.days} />
        </div>
      </section>

      <div className="asymmetric-grid u-mb-6">
        <section className="hairline-block">
          <span className="eyebrow">Fault frequency (7d)</span>
          {weekly.faultTotals.length === 0 ? (
            <p className="ash u-mt-3 u-text-sm">
              No faults recorded this week.
            </p>
          ) : (
            <div className="u-grid u-gap-3 u-mt-3">
              {weekly.faultTotals.map((f) => (
                <div key={f.code} className="u-grid u-grid-fault u-gap-3 u-items-center u-text-sm">
                  <span>{faultLabel(f.code)}</span>
                  <div className="u-h-4px u-bg-rule">
                    <div
                      className="u-h-full u-bg-signal"
                      style={{ width: `${Math.max(4, (f.count / maxFault) * 100)}%` }}
                    />
                  </div>
                  <span className="numeral u-text-right">
                    {f.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="hairline-block">
          <div className="u-flex u-justify-space-between u-items-center">
            <span className="eyebrow">Tester cohort ({cohort.length})</span>
            <button type="button" className="btn-secondary" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Cancel' : 'Add tester'}
            </button>
          </div>
          {showAdd && (
            <form
              
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTester.trim()) return;
                onAddTester(newTester.trim());
                setNewTester('');
                setShowAdd(false);
              }}
             className="u-flex u-gap-2 u-mt-3">
              <input
                className="field-input"
                value={newTester}
                onChange={(e) => setNewTester(e.target.value)}
                placeholder="Tester name"
                aria-label="New tester name"
              />
              <button type="submit" className="btn-primary" disabled={!newTester.trim()}>
                <RollText text="Add" />
              </button>
            </form>
          )}
          <div className="u-grid u-gap-2 u-mt-3">
            {cohort.map((row) => (
              <button
                key={row.profile.id}
                type="button"
                className={`btn-outline ${row.profile.id === profile.id ? 'is-active' : ''} u-justify-space-between`}
                
                onClick={() => onSelectProfile(row.profile.id)}
              >
                <span>{row.profile.name}</span>
                <span className="numeral ash">
                  {plural(row.sessions, 'set')} · {row.accuracy}%
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="hairline-block">
        <div className="u-flex u-justify-space-between u-items-baseline u-mb-3">
          <h2 className="eyebrow">Recorded sessions ({ordered.length})</h2>
        </div>

        {ordered.length === 0 ? (
          <p className="ash u-text-sm">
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
                className="btn-outline u-justify-center u-min-w-44px"
                aria-label="Inspect session plates"
                onClick={() => onOpenSummary(s)}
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
