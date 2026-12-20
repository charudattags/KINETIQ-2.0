import { useState } from 'react';
import {
  cohortSummary,
  EXERCISE_BY_ID,
  faultLabel,
  type SessionRecord,
  type UserProfile,
  type WeekSummary,
} from '../../sdk';
import { WeeklyChart } from '../components/WeeklyChart';
import { IconArrow, IconChart, IconCheck, IconDownload, IconGhost, IconPlus, IconTarget } from '../icons';

interface ProgressViewProps {
  profile: UserProfile;
  profiles: UserProfile[];
  sessions: SessionRecord[];
  allSessions: SessionRecord[];
  weekly: WeekSummary;
  accent: string;
  onSelectProfile: (id: string) => void;
  onOpenSummary: (session: SessionRecord) => void;
  onExport: (kind: 'json' | 'csv') => void;
  onImportBackup: (rawJson: string) => Promise<{ profiles: number; sessions: number }>;
  onAddTester: (name: string) => void;
}

const dtf = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export function ProgressView({
  profile,
  profiles,
  sessions,
  allSessions,
  weekly,
  accent,
  onSelectProfile,
  onOpenSummary,
  onExport,
  onImportBackup,
  onAddTester,
}: ProgressViewProps) {
  const [newTester, setNewTester] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const cohort = cohortSummary(profiles, allSessions);
  const maxFault = Math.max(1, ...weekly.faultTotals.map((f) => f.count));
  const ordered = [...sessions].reverse();

  return (
    <section className="view progress-view">
      <header className="progress-head">
        <div>
          <span className="eyebrow">
            <IconChart size={15} /> Weekly progress studio
          </span>
          <h1 className="progress-title">{profile.name}</h1>
          <p className="progress-sub">
            {profile.tag} · {profile.note}
          </p>
        </div>
        <div className="progress-head-actions">
          <div className="export-actions">
            <button type="button" className="btn btn-tonal small-btn" onClick={() => onExport('json')}>
              <IconDownload size={15} /> JSON
            </button>
            <button type="button" className="btn btn-tonal small-btn" onClick={() => onExport('csv')}>
              <IconDownload size={15} /> CSV
            </button>
            <label className="btn btn-ghost small-btn" style={{ cursor: 'pointer' }}>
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
                    .then((r) => setImportNotice(`Imported ${r.profiles} profiles, ${r.sessions} sessions.`))
                    .catch((err) => setImportNotice(err instanceof Error ? err.message : 'Invalid backup JSON.'));
                }}
              />
            </label>
          </div>
          {importNotice && <p className="tiny muted">{importNotice}</p>}
        </div>
      </header>

      <div className="hero-metrics">
        <div className="hero-metric">
          <span className="hero-label">Weekly form accuracy</span>
          <span className="hero-value">
            {weekly.accuracy}
            <small>%</small>
          </span>
          <span className={`hero-note ${weekly.deltaAccuracy >= 0 ? 'is-up' : 'is-down'}`}>
            {weekly.deltaAccuracy >= 0 ? '+' : ''}
            {weekly.deltaAccuracy} pts vs last week
          </span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Clean reps</span>
          <span className="hero-value">{weekly.cleanReps}</span>
          <span className="hero-note">of {weekly.totalReps} captured</span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Range gained</span>
          <span className="hero-value">
            {weekly.romGain >= 0 ? '+' : ''}
            {weekly.romGain}
            <small>°</small>
          </span>
          <span className="hero-note">average ROM {weekly.rom}°</span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Active streak</span>
          <span className="hero-value">{weekly.streak}</span>
          <span className="hero-note">{weekly.streak === 1 ? 'day' : 'days'} with a session</span>
        </div>
      </div>

      <section className="chart-band">
        <div className="band-head">
          <h2 className="band-title">Seven-day form trend</h2>
          <span className="band-note mono">
            {weekly.sessions} sessions · {weekly.totalReps} reps
          </span>
        </div>
        <WeeklyChart days={weekly.days} accent={accent} />
      </section>

      <div className="progress-columns">
        <section className="fault-band">
          <div className="band-head">
            <h2 className="band-title">Fault trend</h2>
            <span className="band-note mono">last 7 days</span>
          </div>
          {weekly.faultTotals.length === 0 && (
            <p className="muted small">
              No faults recorded this week. Record a set in the live studio to populate the clinical breakdown.
            </p>
          )}
          <div className="fault-rows">
            {weekly.faultTotals.map((fault) => (
              <div className="fault-row" key={fault.code}>
                <span className="fault-name">{faultLabel(fault.code)}</span>
                <span className="fault-bar">
                  <span
                    className="fault-bar-fill"
                    style={{ width: `${Math.max(6, (fault.count / maxFault) * 100)}%`, background: accent }}
                  />
                </span>
                <span className="fault-count mono">{fault.count}</span>
              </div>
            ))}
          </div>
          <p className="muted tiny">
            Faults are counted per repetition. A rep can carry more than one fault, which is why the totals can exceed
            the clean-rep gap.
          </p>
        </section>

        <section className="cohort">
          <div className="band-head">
            <h2 className="band-title">Cohort evaluation</h2>
            <button type="button" className="link-btn" onClick={() => setShowAdd((v) => !v)}>
              <IconPlus size={14} /> Add tester
            </button>
          </div>
          {showAdd && (
            <form
              className="add-tester"
              onSubmit={(event) => {
                event.preventDefault();
                if (!newTester.trim()) return;
                onAddTester(newTester.trim());
                setNewTester('');
                setShowAdd(false);
              }}
            >
              <input
                value={newTester}
                onChange={(event) => setNewTester(event.target.value)}
                placeholder="Tester name"
                aria-label="New tester name"
              />
              <button type="submit" className="btn btn-primary small-btn" disabled={!newTester.trim()}>
                <IconCheck size={15} /> Add
              </button>
            </form>
          )}
          <div className="cohort-head mono">
            <span>Tester</span>
            <span>Sessions</span>
            <span>Accuracy</span>
            <span>Fault reduction</span>
          </div>
          {cohort.map((row) => (
            <button
              type="button"
              key={row.profile.id}
              className={`cohort-row ${row.profile.id === profile.id ? 'is-active' : ''}`}
              onClick={() => onSelectProfile(row.profile.id)}
            >
              <span className="cohort-name">
                <span className="context-avatar small">{row.profile.name.slice(0, 1)}</span>
                <span>
                  {row.profile.name}
                  <em className="cohort-tag">{row.profile.tag}</em>
                </span>
              </span>
              <span className="mono">{row.sessions}</span>
              <span className="mono">{row.accuracy}%</span>
              <span className={`mono ${row.faultReduction > 0 ? 'is-up' : ''}`}>
                {row.faultReduction > 0 ? '−' : ''}
                {Math.abs(row.faultReduction)}%
              </span>
            </button>
          ))}
          <p className="muted tiny">
            Cohorts are stored locally in IndexedDB. Exports include every tester so you can attach them to your
            project documentation.
          </p>
        </section>
      </div>

      <section className="session-band">
        <div className="band-head">
          <h2 className="band-title">Session history</h2>
          <span className="band-note mono">{ordered.length} recorded</span>
        </div>
        {ordered.length === 0 && (
          <div className="empty-row">
            <IconTarget size={20} />
            <div>
              <strong>No sessions for {profile.name} yet.</strong>
              <p className="muted small">
                Open the live studio, record a set, and the weekly metrics and fault trend fill in automatically.
              </p>
            </div>
          </div>
        )}
        <div className="session-rows">
          {ordered.map((session) => (
            <div className="session-row" key={session.id}>
              <span className="session-date">
                <b>{weekday.format(new Date(session.dateISO))}</b>
                <em>{dtf.format(new Date(session.dateISO))}</em>
              </span>
              <span className="session-ex">{EXERCISE_BY_ID[session.exerciseId].name}</span>
              <span className="session-metrics mono">
                {session.totalReps} reps · {session.goodReps} clean
              </span>
              <span className="session-accuracy">
                <span className="session-accuracy-bar">
                  <span style={{ width: `${session.formAccuracyPct}%`, background: accent }} />
                </span>
                <b className="mono">{Math.round(session.formAccuracyPct)}%</b>
              </span>
              <span className="session-fault">
                {session.dominantFault ? faultLabel(session.dominantFault) : 'none'}
              </span>
              <button
                type="button"
                className="icon-pill"
                title="Inspect session summary"
                aria-label="Inspect session summary"
                onClick={() => onOpenSummary(session)}
              >
                <IconGhost size={16} />
                <IconArrow size={12} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}
