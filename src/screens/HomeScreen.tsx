import {
  EXERCISE_BY_ID,
  EXERCISES,
  type ExerciseId,
  type SessionRecord,
  type UserProfile,
  type WeekSummary,
} from '../sdk';
import { MarkArrow, MarkTick } from '../ui/components/Marks';
import { RollText } from '../ui/components/RollText';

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
          <h1 className="display u-text-hero u-mt-2">
            Select &amp; Measure
          </h1>
          <p className="measure ash u-mt-3 u-mb-5">
            {selected.description}
          </p>

          <div className="exercise-list" role="radiogroup" aria-label="Exercise protocol">
            {EXERCISES.map((item, idx) => {
              const active = item.id === exercise;
              return (
                <button
                  key={item.id}
                  id={`exercise-option-${item.id}`}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  tabIndex={active ? 0 : -1}
                  className={`exercise-row ${active ? 'is-selected' : ''}`}
                  onClick={() => onExercise(item.id)}
                  onKeyDown={(e) => {
                    const dir =
                      e.key === 'ArrowDown' || e.key === 'ArrowRight'
                        ? 1
                        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
                          ? -1
                          : 0;
                    if (!dir && e.key !== 'Home' && e.key !== 'End') return;
                    e.preventDefault();
                    const next = dir
                      ? EXERCISES[(idx + dir + EXERCISES.length) % EXERCISES.length]
                      : e.key === 'Home'
                        ? EXERCISES[0]
                        : EXERCISES[EXERCISES.length - 1];
                    onExercise(next.id);
                    requestAnimationFrame(() => {
                      document.getElementById(`exercise-option-${next.id}`)?.focus();
                    });
                  }}
                >
                  <span className="numeral ash">{String(idx + 1).padStart(2, '0')}</span>
                  <span>
                    <strong className="u-block u-fw-500">{item.name}</strong>
                    <span className="ash u-text-sm">
                      {item.tagline}
                    </span>
                  </span>
                  <span className={`numeral u-text-sm ${active ? 'u-text-signal' : 'ash'}`}>
                    {item.targetReps} reps
                  </span>
                </button>
              );
            })}
          </div>

          <div className="u-flex u-wrap u-gap-4 u-items-center u-mt-5">
            <button type="button" className="btn-primary" onClick={onStartCamera}>
              <RollText text="Calibrate & start camera" /> <MarkArrow size={16} />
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

          <div className="u-flex u-wrap u-gap-4 u-mt-4">
            <button type="button" className="btn-secondary" onClick={onStartSimulated}>
              Simulated rig demo
            </button>
            <label className="btn-secondary u-cursor-pointer">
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

        <aside className="u-grid u-gap-5">
          <div className="hairline-block">
            <span className="eyebrow">Active subject</span>
            <h2 className="u-text-lead u-fw-500 u-mt-2">
              {profile.name}
            </h2>
            <p className="ash u-text-sm">
              {profile.tag}
            </p>
          </div>

          <div className="hairline-block">
            <span className="eyebrow">7-day measurement log</span>
            {weekly.sessions === 0 ? (
              <p className="ash u-mt-3 u-text-sm">
                No sessions recorded yet. Complete a calibrated set to populate accuracy, range, and rep strips.
              </p>
            ) : (
              <div className="u-grid u-gap-2 u-mt-3">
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
            <div className="u-flex u-wrap u-gap-4 u-mt-3">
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
            <p className="ash u-mt-2 u-text-sm">
              Video frames are processed locally via WebAssembly/WebGL and discarded immediately. Only landmark telemetry you choose to save stays in IndexedDB.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
