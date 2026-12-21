import {
  EXERCISE_BY_ID,
  EXERCISES,
  type ExerciseId,
  type SessionRecord,
  type UserProfile,
  type WeekSummary,
} from '../sdk';
import { MarkArrow, MarkTick } from '../ui/components/Marks';

interface HomeScreenProps {
  profile: UserProfile;
  exercise: ExerciseId;
  rehab: boolean;
  weekly: WeekSummary;
  latestSession: SessionRecord | null;
  onExercise: (id: ExerciseId) => void;
  onRehab: (value: boolean) => void;
  onStartCamera: () => void;
  onStartSimulated: () => void;
  onStartVideoFile: (file: File) => void;
  onRunReferenceVideo: () => void;
  onOpenProgress: () => void;
  onOpenCoach: () => void;
  onOpenReplay: () => void;
}

export function HomeScreen({
  profile,
  exercise,
  rehab,
  weekly,
  latestSession,
  onExercise,
  onRehab,
  onStartCamera,
  onStartSimulated,
  onStartVideoFile,
  onRunReferenceVideo,
  onOpenProgress,
  onOpenCoach,
  onOpenReplay,
}: HomeScreenProps) {
  const selected = EXERCISE_BY_ID[exercise];

  return (
    <section className="plate-page">
      <div className="asymmetric-grid">
        <div>
          <span className="eyebrow">01 · Movement protocol</span>
          <h1 className="display" style={{ fontSize: 'var(--text-hero)', marginTop: 'var(--sp-2)' }}>
            Select &amp; Measure
          </h1>
          <p className="measure ash" style={{ marginTop: 'var(--sp-3)', marginBottom: 'var(--sp-5)' }}>
            {selected.description}
          </p>

          <div className="exercise-list" role="radiogroup" aria-label="Exercise protocol">
            {EXERCISES.map((item, idx) => {
              const active = item.id === exercise;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`exercise-row ${active ? 'is-selected' : ''}`}
                  onClick={() => onExercise(item.id)}
                >
                  <span className="numeral ash">{String(idx + 1).padStart(2, '0')}</span>
                  <span>
                    <strong style={{ display: 'block', fontWeight: 500 }}>{item.name}</strong>
                    <span className="ash" style={{ fontSize: 'var(--text-sm)' }}>
                      {item.tagline}
                    </span>
                  </span>
                  <span className="numeral" style={{ fontSize: 'var(--text-sm)', color: active ? 'var(--signal)' : 'var(--ash)' }}>
                    {item.targetReps} reps
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', alignItems: 'center', marginTop: 'var(--sp-5)' }}>
            <button type="button" className="btn-primary" onClick={onStartCamera}>
              Calibrate &amp; start camera <MarkArrow size={16} />
            </button>

            <button
              type="button"
              className={`btn-outline ${rehab ? 'is-active' : ''}`}
              aria-pressed={rehab}
              onClick={() => onRehab(!rehab)}
            >
              {rehab && <MarkTick size={15} />}
              Post-op safe range
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', marginTop: 'var(--sp-4)' }}>
            <button type="button" className="btn-secondary" onClick={onStartSimulated}>
              Simulated rig demo
            </button>
            <label className="btn-secondary" style={{ cursor: 'pointer' }}>
              Analyze video (.mp4 / .webm)
              <input
                type="file"
                accept="video/*,.mp4,.webm,.ogv,.mov"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onStartVideoFile(file);
                }}
              />
            </label>
            <button type="button" className="btn-secondary" onClick={onRunReferenceVideo}>
              Run CC-BY squat video
            </button>
          </div>
        </div>

        <aside style={{ display: 'grid', gap: 'var(--sp-5)' }}>
          <div className="hairline-block">
            <span className="eyebrow">Active subject</span>
            <h2 style={{ fontSize: 'var(--text-lead)', fontWeight: 500, marginTop: 'var(--sp-2)' }}>
              {profile.name}
            </h2>
            <p className="ash" style={{ fontSize: 'var(--text-sm)' }}>
              {profile.tag}
            </p>
          </div>

          <div className="hairline-block">
            <span className="eyebrow">7-day measurement log</span>
            {weekly.sessions === 0 ? (
              <p className="ash" style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--text-sm)' }}>
                No sessions recorded yet. Complete a calibrated set to populate accuracy, range, and rep strips.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
                <div className="hud-metric-line">
                  <span className="ash">Weekly accuracy</span>
                  <span className="numeral">{weekly.accuracy}%</span>
                </div>
                <div className="hud-metric-line">
                  <span className="ash">Clean reps</span>
                  <span className="numeral">
                    {weekly.cleanReps} / {weekly.totalReps}
                  </span>
                </div>
                <div className="hud-metric-line">
                  <span className="ash">Best rep score</span>
                  <span className="numeral">{weekly.bestScore} / 100</span>
                </div>
                {latestSession && (
                  <div className="hud-metric-line">
                    <span className="ash">Last set</span>
                    <span className="numeral">{EXERCISE_BY_ID[latestSession.exerciseId].short}</span>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', marginTop: 'var(--sp-3)' }}>
              <button type="button" className="btn-secondary" onClick={onOpenProgress}>
                Open full log
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenCoach}>
                Open Form Coach
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenReplay}>
                Open Ghost Replay
              </button>
            </div>
          </div>

          <div className="hairline-block">
            <span className="eyebrow">On-device privacy</span>
            <p className="ash" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--text-sm)' }}>
              Video frames are processed locally via WebAssembly/WebGL and discarded immediately. Only landmark telemetry you choose to save stays in IndexedDB.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
