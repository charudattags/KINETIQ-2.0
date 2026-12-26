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
import { mountKinetiqStage } from '../ui/gl/stage';
import { runSummaryReveal } from '../ui/motion';
import { MarkArrow, MarkCross, MarkTick } from '../ui/components/Marks';
import { RollText } from '../ui/components/RollText';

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

function stripBounds(frames: RecordedFrame[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let seen = 0;
  for (const frame of frames) {
    for (const p of frame.landmarks) {
      if (!p || p.visibility < 0.3) continue;
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
      seen += 1;
    }
  }
  if (!seen) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const padX = Math.max(0.02, (maxX - minX) * 0.08);
  const padY = Math.max(0.02, (maxY - minY) * 0.06);
  return { minX: minX - padX, minY: minY - padY, maxX: maxX + padX, maxY: maxY + padY };
}

function MuybridgeStrip({ frames, good }: { frames: RecordedFrame[]; good: boolean }) {
  if (!frames.length) {
    return <p className="ash u-text-sm">No keyframes stored for this plate.</p>;
  }
  const slotW = 92;
  const slotH = 114;
  const plot = { x: 8, y: 6, w: slotW - 16, h: slotH - 30 };
  const width = frames.length * slotW;
  const b = stripBounds(frames);
  const bw = Math.max(0.05, b.maxX - b.minX);
  const bh = Math.max(0.05, b.maxY - b.minY);
  const scale = Math.min(plot.w / bw, plot.h / bh);
  const offsetX = plot.x + (plot.w - bw * scale) / 2 - b.minX * scale;
  const offsetY = plot.y + (plot.h - bh * scale) / 2 - b.minY * scale;

  return (
    <svg
      viewBox={`0 0 ${width} ${slotH}`}
      className="muybridge-svg"
      style={{ maxWidth: width }}
      role="img"
      aria-label={`Muybridge motion study strip with ${frames.length} exposures`}
    >
      {frames.map((frame, i) => {
        const x0 = i * slotW;
        const hasFault = frame.faults.length > 0;
        const lineClass = hasFault ? 'strip-line is-fault' : good ? 'strip-line' : 'strip-line is-ash';
        const captionClass = hasFault ? 'strip-caption is-fault' : 'strip-caption';
        return (
          <g key={i} transform={`translate(${x0}, 0)`}>
            <rect x={1} y={1} width={slotW - 2} height={slotH - 20} className="strip-cell" />
            {STRIP_BONES.map(([a, bIdx], bi) => {
              const pa = get(frame.landmarks, a);
              const pb = get(frame.landmarks, bIdx);
              if (pa.visibility < 0.3 || pb.visibility < 0.3) return null;
              return (
                <line
                  key={bi}
                  x1={offsetX + pa.x * scale}
                  y1={offsetY + pa.y * scale}
                  x2={offsetX + pb.x * scale}
                  y2={offsetY + pb.y * scale}
                  className={lineClass}
                  strokeDasharray={hasFault ? '3 2' : undefined}
                />
              );
            })}
            <text x={slotW / 2} y={slotH - 5} textAnchor="middle" className={captionClass}>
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
  tier: MotionTier;
  onStartMeasure: () => void;
  onInspectCapture: (capture: CapturedRep) => void;
  onOpenProgress: () => void;
  onAsk: (question: string) => void;
  onWebglError: () => void;
}

export function SummaryScreen({
  session,
  tier,
  onStartMeasure,
  onInspectCapture,
  onOpenProgress,
  onAsk,
  onWebglError,
}: SummaryScreenProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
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
  const activeStrip =
    reps[selectedPlateIdx]?.replayFrames ??
    reps[selectedPlateIdx]?.strip ??
    reps[0]?.replayFrames ??
    reps[0]?.strip ??
    [];

  useEffect(() => {
    const box = stageRef.current;
    if (!box || !activeStrip.length) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;

    void mountKinetiqStage({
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
        <h1 className="display u-text-title u-mt-2">
          No completed set yet
        </h1>
        <p className="measure ash u-mt-3 u-mb-5">
          Complete a set in Measure and hold Stop to expose numbered Muybridge rep strips, form scores, and personal-best tracking.
        </p>
        <button type="button" className="btn-primary" onClick={onStartMeasure}>
          <RollText text="Open measurement stage" /> <MarkArrow size={16} />
        </button>
      </section>
    );
  }

  const meta = EXERCISE_BY_ID[session.exerciseId];
  const hasPersonalBest = reps.some((r) => r.score.isPersonalBest);

  return (
    <div ref={rootRef} className="summary-root">
      {hasPersonalBest && (
        <div className="pb-fullbleed" data-summary-hero data-summary-item>
          <div>
            <span className="eyebrow">Personal best exposure</span>
            <h2 className="display u-text-hero u-mt-1">
              Peak Form {Math.round(session.bestRepScore ?? 0)}/100
            </h2>
          </div>
          <div className="numeral u-text-lead">
            {meta.name} · {session.dateISO.slice(0, 10)}
          </div>
        </div>
      )}

      <section className="plate-page">
      <div className="asymmetric-grid" data-summary-hero={!hasPersonalBest || undefined} data-summary-item>
        <div>
          <span className="eyebrow">03 · Session summary · {session.dateISO.slice(0, 10)}</span>
          <h1 className="display u-text-title u-mt-2">
            {meta.name}
          </h1>
          <div className="ledger summary-ledger">
            <div className="ledger-row">
              <span className="ledger-key">Mean score</span>
              <span className="ledger-val">
                <span className="numeral ledger-num">{Math.round(session.avgScore ?? session.formAccuracyPct)}</span>
                <span className="ash ledger-note">/ 100</span>
              </span>
            </div>
            <div className="ledger-row">
              <span className="ledger-key">Clean reps</span>
              <span className="ledger-val">
                <span className="numeral ledger-num">
                  {session.goodReps}/{session.totalReps}
                </span>
              </span>
            </div>
            <div className="ledger-row">
              <span className="ledger-key">Avg ROM</span>
              <span className="ledger-val">
                <span className="numeral ledger-num">{Math.round(session.avgRomDegrees)}°</span>
              </span>
            </div>
            <div className="ledger-row">
              <span className="ledger-key">Focus</span>
              <span className="ledger-val">
                {session.dominantFault ? faultLabel(session.dominantFault) : 'Clean form'}
              </span>
            </div>
          </div>

          <div className="u-flex u-wrap u-gap-4 u-items-center u-mt-5">
            <button type="button" className="btn-primary" onClick={onStartMeasure}>
              <RollText text="Measure new set" /> <MarkArrow size={16} />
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
          
          role="img"
          aria-label="3D landmark trajectory view"
         className="u-min-h-280px u-h-320px u-border-rule u-grid u-place-center">
          {!activeStrip.length && <span className="ash">No 3D keyframes stored</span>}
        </div>
      </div>

      <section className="u-mt-6">
        <div className="u-flex u-justify-space-between u-items-baseline u-mb-3">
          <h2 className="eyebrow">Repetition plates ({reps.length})</h2>
          <span className="numeral ash u-text-sm">
            Solid + tick = clean / Dashed + cross = fault
          </span>
        </div>

        {reps.length === 0 ? (
          <p className="ash">No per-rep keyframe strips stored for this session.</p>
        ) : (
          reps.map((rep, idx) => {
            const storedFrames = rep.replayFrames ?? rep.strip ?? [];
            const replayCap: CapturedRep | null =
              storedFrames.length >= 2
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
                : null;
            return (
              <article key={`${session.id}-${idx}-${rep.index}`} className="muybridge-plate" data-summary-plate data-summary-item>
                <div className="plate-head">
                  <div className="u-flex u-items-center u-gap-3 u-wrap">
                    <span className="numeral u-fw-500">
                      PLATE {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className={`numeral ${rep.good ? 'u-text-bone' : 'u-text-signal'}`}>
                      {rep.good ? <MarkTick size={14} /> : <MarkCross size={14} />} {rep.score.total}/100
                    </span>
                    <span className="numeral ash u-text-sm">
                      ROM {Math.round(rep.romDeg)}° · {(rep.durationMs / 1000).toFixed(1)}s
                    </span>
                    {rep.score.isPersonalBest && (
                      <span className="numeral u-text-signal">
                        PB
                      </span>
                    )}
                  </div>
                  <div className="u-flex u-gap-3 u-items-center">
                    <span className="ash u-text-sm">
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
    </div>
  );
}
