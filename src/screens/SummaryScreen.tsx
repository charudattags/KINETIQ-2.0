import { useEffect, useRef, useState } from 'react';
import {
  EXERCISE_BY_ID,
  fault,
  faultLabel,
  get,
  type CapturedRep,
  type MotionTier,
  type RecordedFrame,
  type SessionRecord,
} from '../sdk';
import { mountMareyStage } from '../ui/gl/stage';
import { runSummaryReveal } from '../ui/motion';
import { MarkArrow, MarkCross, MarkTick } from '../ui/components/Marks';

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

function MuybridgeStrip({ frames, good }: { frames: RecordedFrame[]; good: boolean }) {
  if (!frames.length) {
    return <p className="ash" style={{ fontSize: 'var(--text-sm)' }}>No keyframes stored for this plate.</p>;
  }
  const slotW = 92;
  const slotH = 114;
  const width = frames.length * slotW;

  return (
    <svg
      viewBox={`0 0 ${width} ${slotH}`}
      style={{ width: '100%', maxWidth: width, height: 114, display: 'block' }}
      role="img"
      aria-label={`Muybridge motion study strip with ${frames.length} exposures`}
    >
      {frames.map((frame, i) => {
        const x0 = i * slotW;
        const hasFault = frame.faults.length > 0;
        const stroke = hasFault ? '#FF4D1F' : good ? '#E8E3D6' : '#8C897F';
        return (
          <g key={i} transform={`translate(${x0}, 0)`}>
            <rect
              x={1}
              y={2}
              width={slotW - 2}
              height={slotH - 20}
              fill="none"
              stroke="rgba(232,227,214,0.16)"
              strokeWidth={1}
            />
            {STRIP_BONES.map(([a, b], bi) => {
              const pa = get(frame.landmarks, a);
              const pb = get(frame.landmarks, b);
              if (pa.visibility < 0.3 || pb.visibility < 0.3) return null;
              return (
                <line
                  key={bi}
                  x1={6 + pa.x * (slotW - 12)}
                  y1={6 + pa.y * (slotH - 28)}
                  x2={6 + pb.x * (slotW - 12)}
                  y2={6 + pb.y * (slotH - 28)}
                  stroke={stroke}
                  strokeWidth={1.5}
                  strokeDasharray={hasFault ? '3 2' : undefined}
                />
              );
            })}
            <text
              x={slotW / 2}
              y={slotH - 4}
              textAnchor="middle"
              fill={hasFault ? '#FF4D1F' : '#8C897F'}
              fontSize="10"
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

interface SummaryScreenProps {
  session: SessionRecord | null;
  captures: CapturedRep[];
  tier: MotionTier;
  onStartMeasure: () => void;
  onInspectCapture: (capture: CapturedRep) => void;
  onOpenProgress: () => void;
  onAsk: (question: string) => void;
  onWebglError: () => void;
}

export function SummaryScreen({
  session,
  captures,
  tier,
  onStartMeasure,
  onInspectCapture,
  onOpenProgress,
  onAsk,
  onWebglError,
}: SummaryScreenProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [selectedPlateIdx, setSelectedPlateIdx] = useState(0);

  useEffect(() => {
    if (!session || !rootRef.current) return;
    let revert: (() => void) | undefined;
    void runSummaryReveal(rootRef.current, tier).then((fn) => {
      revert = fn;
    });
    return () => revert?.();
  }, [session?.id, tier]);

  const reps = session?.reps ?? [];
  const activeStrip = reps[selectedPlateIdx]?.strip ?? captures[0]?.frames ?? [];

  useEffect(() => {
    const box = stageRef.current;
    if (!box || !activeStrip.length) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;

    void mountMareyStage({
      container: box,
      frames: activeStrip,
      animate: tier !== 'minimal',
      isCancelled: () => cancelled,
      onWebglError,
    }).then((handle) => {
      if (cancelled) {
        handle?.dispose();
      } else {
        dispose = handle?.dispose;
      }
    });

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [activeStrip, tier, onWebglError]);

  if (!session) {
    return (
      <section className="plate-page">
        <span className="eyebrow">03 · Motion-study plates</span>
        <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-2)' }}>
          No completed set yet
        </h1>
        <p className="measure ash" style={{ marginTop: 'var(--sp-3)', marginBottom: 'var(--sp-5)' }}>
          Complete a set in Measure and hold Stop to expose numbered Muybridge rep strips, form scores, and personal-best tracking.
        </p>
        <button type="button" className="btn-primary" onClick={onStartMeasure}>
          Open measurement stage <MarkArrow size={16} />
        </button>
      </section>
    );
  }

  const meta = EXERCISE_BY_ID[session.exerciseId];
  const hasPersonalBest = reps.some((r) => r.score.isPersonalBest);

  return (
    <section ref={rootRef} className="plate-page">
      {hasPersonalBest && (
        <div className="pb-fullbleed" data-summary-hero data-summary-item>
          <div>
            <span className="eyebrow">Personal best exposure</span>
            <h2 className="display" style={{ fontSize: 'var(--text-hero)', marginTop: 'var(--sp-1)' }}>
              Peak Form {Math.round(session.bestRepScore ?? 0)}/100
            </h2>
          </div>
          <div className="numeral" style={{ fontSize: 'var(--text-lead)' }}>
            {meta.name} · {session.dateISO.slice(0, 10)}
          </div>
        </div>
      )}

      <div className="asymmetric-grid" data-summary-hero={!hasPersonalBest || undefined} data-summary-item>
        <div>
          <span className="eyebrow">03 · Session summary · {session.dateISO.slice(0, 10)}</span>
          <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-2)' }}>
            {meta.name}
          </h1>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 'var(--sp-4)', marginTop: 'var(--sp-5)', paddingTop: 'var(--sp-4)', borderTop: '1px solid var(--rule)' }}>
            <div>
              <span className="eyebrow">Mean score</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {Math.round(session.avgScore ?? session.formAccuracyPct)}
              </div>
            </div>
            <div>
              <span className="eyebrow">Clean reps</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {session.goodReps}/{session.totalReps}
              </div>
            </div>
            <div>
              <span className="eyebrow">Avg ROM</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {Math.round(session.avgRomDegrees)}°
              </div>
            </div>
            <div>
              <span className="eyebrow">Focus</span>
              <div style={{ fontSize: 'var(--text-lead)', marginTop: 'var(--sp-1)' }}>
                {session.dominantFault ? faultLabel(session.dominantFault) : 'Clean form'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-4)', alignItems: 'center', marginTop: 'var(--sp-5)' }}>
            <button type="button" className="btn-primary" onClick={onStartMeasure}>
              Measure new set <MarkArrow size={16} />
            </button>
            <button type="button" className="btn-secondary" onClick={onOpenProgress}>
              Weekly log
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                onAsk(
                  session.dominantFault
                    ? `My ${meta.name.toLowerCase()} set had ${faultLabel(session.dominantFault)}. How do I correct it?`
                    : `My ${meta.name.toLowerCase()} set scored ${Math.round(session.avgScore ?? session.formAccuracyPct)}/100 cleanly. How should I progress safely?`,
                )
              }
            >
              Ask coach
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          style={{
            minHeight: 280,
            height: 320,
            border: '1px solid var(--rule)',
            display: 'grid',
            placeItems: 'center',
          }}
          aria-label="3D landmark trajectory view"
        >
          {!activeStrip.length && <span className="ash">No 3D keyframes stored</span>}
        </div>
      </div>

      <section style={{ marginTop: 'var(--sp-6)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 'var(--sp-3)' }}>
          <h2 className="eyebrow">Repetition plates ({reps.length})</h2>
          <span className="numeral ash" style={{ fontSize: 'var(--text-sm)' }}>
            Solid + tick = clean / Dashed + cross = fault
          </span>
        </div>

        {reps.length === 0 ? (
          <p className="ash">No per-rep keyframe strips stored for this session.</p>
        ) : (
          reps.map((rep, idx) => {
            const liveCap = captures.find(
              (c) => c.result.index === rep.index && c.exerciseId === session.exerciseId,
            );
            const storedFrames = rep.replayFrames ?? rep.strip ?? [];
            const replayCap: CapturedRep | null =
              liveCap ??
              (storedFrames.length >= 2
                ? {
                    id: `${session.id}-rep-${rep.index}`,
                    exerciseId: session.exerciseId,
                    source: session.source === 'clip' ? 'recorded' : 'live',
                    frames: storedFrames,
                    strip: rep.strip,
                    result: {
                      index: rep.index,
                      exerciseId: session.exerciseId,
                      startedAt: storedFrames[0].t,
                      endedAt: storedFrames[storedFrames.length - 1].t,
                      durationMs: rep.durationMs,
                      good: rep.good,
                      romDeg: rep.romDeg,
                      depthDeg: rep.depthDeg,
                      rehab: Boolean(session.rehab),
                      peaks: {},
                      score: rep.score,
                      faults: rep.faultDetails?.length
                        ? rep.faultDetails.map((d) =>
                            fault(d.code, 'medium', faultLabel(d.code), faultLabel(d.code), d.measured, d.target, [], d.unit),
                          )
                        : rep.faults.map((code) =>
                            fault(code, 'medium', faultLabel(code), faultLabel(code), 0, 0, []),
                          ),
                    },
                  }
                : null);
            return (
              <article key={`${session.id}-${idx}-${rep.index}`} className="muybridge-plate" data-summary-plate data-summary-item>
                <div className="plate-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
                    <span className="numeral" style={{ fontWeight: 500 }}>
                      PLATE {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="numeral" style={{ color: rep.good ? 'var(--bone)' : 'var(--signal)' }}>
                      {rep.good ? <MarkTick size={14} /> : <MarkCross size={14} />} {rep.score.total}/100
                    </span>
                    <span className="numeral ash" style={{ fontSize: 'var(--text-sm)' }}>
                      ROM {Math.round(rep.romDeg)}° · {(rep.durationMs / 1000).toFixed(1)}s
                    </span>
                    {rep.score.isPersonalBest && (
                      <span className="numeral" style={{ color: 'var(--signal)' }}>
                        PB
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
                    <span className="ash" style={{ fontSize: 'var(--text-sm)' }}>
                      {rep.faults.length ? rep.faults.map((f) => faultLabel(f)).join(' / ') : 'All checks passed'}
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setSelectedPlateIdx(idx)}
                    >
                      3D view
                    </button>
                    {replayCap && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onInspectCapture(replayCap)}
                      >
                        Ghost replay
                      </button>
                    )}
                  </div>
                </div>
                <MuybridgeStrip frames={rep.strip ?? []} good={rep.good} />
              </article>
            );
          })
        )}
      </section>
    </section>
  );
}
