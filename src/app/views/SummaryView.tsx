import {
  EXERCISE_BY_ID,
  faultLabel,
  get,
  type CapturedRep,
  type RecordedFrame,
  type SessionRecord,
} from '../../sdk';
import { IconArrow, IconChart, IconCheck, IconGhost, IconTarget } from '../icons';

const STRIP_BONES: Array<[number, number]> = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

function RepStripSvg({
  frames,
  accent,
  faultColor,
  good,
}: {
  frames: RecordedFrame[];
  accent: string;
  faultColor: string;
  good: boolean;
}) {
  if (!frames.length) {
    return (
      <div className="muted tiny" style={{ padding: '12px 0' }}>
        No frame keyframes stored for this rep.
      </div>
    );
  }
  const slotW = 86;
  const slotH = 110;
  const width = frames.length * slotW;

  return (
    <svg
      viewBox={`0 0 ${width} ${slotH}`}
      style={{ width: '100%', maxWidth: width, height: 110, display: 'block' }}
      role="img"
      aria-label={`Motion study strip with ${frames.length} exposures`}
    >
      {frames.map((frame, i) => {
        const x0 = i * slotW;
        const hasFault = frame.faults.length > 0;
        const stroke = hasFault ? faultColor : good ? accent : '#E8E3D6';
        return (
          <g key={i} transform={`translate(${x0}, 0)`}>
            <rect
              x={2}
              y={4}
              width={slotW - 4}
              height={slotH - 20}
              rx={6}
              fill="rgba(255,255,255,0.03)"
              stroke="rgba(255,255,255,0.08)"
            />
            {STRIP_BONES.map(([a, b], bi) => {
              const pa = get(frame.landmarks, a);
              const pb = get(frame.landmarks, b);
              if (pa.visibility < 0.3 || pb.visibility < 0.3) return null;
              return (
                <line
                  key={bi}
                  x1={6 + pa.x * (slotW - 12)}
                  y1={8 + pa.y * (slotH - 28)}
                  x2={6 + pb.x * (slotW - 12)}
                  y2={8 + pb.y * (slotH - 28)}
                  stroke={stroke}
                  strokeWidth={1.6}
                  strokeDasharray={hasFault ? '3 2' : undefined}
                  strokeLinecap="round"
                />
              );
            })}
            <text
              x={slotW / 2}
              y={slotH - 4}
              textAnchor="middle"
              fill="currentColor"
              opacity={0.55}
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {String(i + 1).padStart(2, '0')} {frame.phase.slice(0, 3).toUpperCase()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface SummaryViewProps {
  session: SessionRecord | null;
  captures: CapturedRep[];
  accent: string;
  faultColor: string;
  onStartLive: () => void;
  onInspectCapture: (capture: CapturedRep) => void;
  onOpenProgress: () => void;
  onAsk: (question: string) => void;
}

export function SummaryView({
  session,
  captures,
  accent,
  faultColor,
  onStartLive,
  onInspectCapture,
  onOpenProgress,
  onAsk,
}: SummaryViewProps) {
  if (!session) {
    return (
      <section className="view progress-view">
        <header className="progress-head">
          <div>
            <span className="eyebrow">
              <IconCheck size={15} /> Session summary
            </span>
            <h1 className="progress-title">No completed set yet</h1>
            <p className="progress-sub">
              Complete at least one repetition in the Live studio and press Stop to generate your motion-study plates, rep scores, and personal best comparison.
            </p>
          </div>
          <div className="progress-head-actions">
            <button type="button" className="btn btn-primary" onClick={onStartLive}>
              Go to Live studio <IconArrow size={15} />
            </button>
          </div>
        </header>
      </section>
    );
  }

  const meta = EXERCISE_BY_ID[session.exerciseId];
  const reps = session.reps ?? [];
  const hasPersonalBest = reps.some((r) => r.score.isPersonalBest);

  return (
    <section className="view progress-view">
      <header className="progress-head">
        <div>
          <span className="eyebrow">
            <IconCheck size={15} /> Session summary · {session.dateISO.slice(0, 10)}
          </span>
          <h1 className="progress-title">{meta.name}</h1>
          <p className="progress-sub">
            {session.totalReps} reps · {session.goodReps} clean · {Math.round(session.durationSec)}s duration
          </p>
        </div>
        <div className="progress-head-actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-tonal small-btn" onClick={onOpenProgress}>
            <IconChart size={15} /> Progress
          </button>
          <button type="button" className="btn btn-primary small-btn" onClick={onStartLive}>
            <IconTarget size={15} /> New set
          </button>
        </div>
      </header>

      {hasPersonalBest && (
        <div
          className="inline-alert"
          style={{
            marginBottom: 20,
            borderColor: accent,
            background: 'rgba(255, 77, 31, 0.14)',
          }}
        >
          <IconCheck size={18} />
          <span>
            <strong>Personal best achieved:</strong> {Math.round(session.bestRepScore ?? 0)} / 100 rep quality score.
          </span>
        </div>
      )}

      <div className="hero-metrics">
        <div className="hero-metric">
          <span className="hero-label">Mean rep score</span>
          <span className="hero-value">
            {Math.round(session.avgScore ?? session.formAccuracyPct)}
            <small>/100</small>
          </span>
          <span className="hero-note">best rep {Math.round(session.bestRepScore ?? 0)}/100</span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Form accuracy</span>
          <span className="hero-value">
            {Math.round(session.formAccuracyPct)}
            <small>%</small>
          </span>
          <span className="hero-note">
            {session.goodReps} of {session.totalReps} clean
          </span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Average ROM</span>
          <span className="hero-value">
            {Math.round(session.avgRomDegrees)}
            <small>°</small>
          </span>
          <span className="hero-note">{session.faultCount} total faults</span>
        </div>
        <div className="hero-metric">
          <span className="hero-label">Primary focus</span>
          <span className="hero-value" style={{ fontSize: '1.35rem' }}>
            {session.dominantFault ? faultLabel(session.dominantFault) : 'Clean'}
          </span>
          <span className="hero-note">
            {session.dominantFault ? (
              <button
                type="button"
                className="link-btn"
                onClick={() =>
                  onAsk(
                    `My ${meta.name.toLowerCase()} set had ${faultLabel(session.dominantFault!)}. How do I correct it?`,
                  )
                }
              >
                Ask physio <IconArrow size={12} />
              </button>
            ) : (
              'All checked criteria passed'
            )}
          </span>
        </div>
      </div>

      <section className="session-band">
        <div className="band-head">
          <h2 className="band-title">Rep motion-study plates</h2>
          <span className="band-note mono">{reps.length} plates</span>
        </div>

        {reps.length === 0 ? (
          <div className="empty-row">
            <IconGhost size={20} />
            <div>
              <strong>Per-rep plates unavailable for this record.</strong>
              <p className="muted small">
                Record a live or clip session to store real landmark strips per repetition.
              </p>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {reps.map((rep) => {
              const liveCap = captures.find((c) => c.result.index === rep.index && c.exerciseId === session.exerciseId);
              return (
                <div
                  key={rep.index}
                  style={{
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 12,
                    padding: 16,
                    display: 'grid',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        PLATE {String(rep.index).padStart(2, '0')}
                      </span>
                      <span className="mono">Score {rep.score.total}/100</span>
                      <span className="muted small mono">
                        ROM {Math.round(rep.romDeg)}° · {(rep.durationMs / 1000).toFixed(1)}s
                      </span>
                      {rep.score.isPersonalBest && (
                        <span className="mono" style={{ color: accent, fontWeight: 700 }}>
                          PB
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="small muted">
                        {rep.faults.length ? rep.faults.map((f) => faultLabel(f)).join(' · ') : 'Clean rep'}
                      </span>
                      {liveCap && (
                        <button
                          type="button"
                          className="btn btn-tonal small-btn"
                          onClick={() => onInspectCapture(liveCap)}
                        >
                          <IconGhost size={14} /> Ghost replay
                        </button>
                      )}
                    </div>
                  </div>
                  <RepStripSvg
                    frames={rep.strip ?? []}
                    accent={accent}
                    faultColor={faultColor}
                    good={rep.good}
                  />
                  <div className="mono muted tiny" style={{ display: 'flex', gap: 18 }}>
                    <span>ROM {rep.score.romScore}/100</span>
                    <span>Control {rep.score.controlScore}/100</span>
                    <span>Symmetry {rep.score.symmetryScore}/100</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
