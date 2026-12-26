import { MotionRecorder } from '../core/recorder';
import { PoseSmoother } from '../core/smoothing';
import { createAnalyzer } from '../exercises/registry';
import type { CapturedRep, ExerciseId, FaultCode, LandmarkClip } from './types';

export interface HeadlessAssessmentReport {
  exerciseId: ExerciseId;
  rehab: boolean;
  frameCount: number;
  totalReps: number;
  goodReps: number;
  avgRomDeg: number;
  avgScore: number;
  bestScore: number;
  faultsByCode: Partial<Record<FaultCode, number>>;
  reps: CapturedRep[];
  elapsedMs: number;
}

/**
 * Runs the KINETIQ SDK assessment pipeline purely in memory with zero DOM dependency.
 * Suitable for Node/Vitest evaluation against recorded landmark JSON and for TestLab.
 */
export function runClipHeadlessly(
  clip: LandmarkClip,
  opts: { smooth?: boolean; bestHistoricalScore?: number } = {},
): HeadlessAssessmentReport {
  const started = performance.now();
  const analyzer = createAnalyzer(clip.exerciseId);
  const recorder = new MotionRecorder(clip.exerciseId);
  const smoother = opts.smooth === false ? null : new PoseSmoother(1.2, 0.015);
  const reps: CapturedRep[] = [];
  const faultsByCode: Partial<Record<FaultCode, number>> = {};
  let bestScore = opts.bestHistoricalScore ?? 0;

  for (let i = 0; i < clip.frames.length; i++) {
    const raw = clip.frames[i];
    const tMs = Number.isFinite(raw.timestamp) ? raw.timestamp : i * (1000 / (clip.fps || 30));
    const frame = smoother ? smoother.filter({ ...raw, timestamp: tMs }, tMs / 1000) : { ...raw, timestamp: tMs };
    const out = analyzer.update(frame, tMs, clip.rehab);
    recorder.push(
      frame,
      out.metrics,
      out.phase,
      out.activeFaults.map((f) => f.code),
    );
    if (out.rep) {
      if (out.rep.score.total > bestScore) {
        bestScore = out.rep.score.total;
        out.rep.score.isPersonalBest = true;
      }
      for (const f of out.rep.faults) {
        faultsByCode[f.code] = (faultsByCode[f.code] ?? 0) + 1;
      }
      reps.push(recorder.capture(out.rep, 'recorded'));
    }
  }

  const totalReps = reps.length;
  const goodReps = reps.filter((r) => r.result.good).length;
  const avgRomDeg = totalReps
    ? Math.round((reps.reduce((a, r) => a + r.result.romDeg, 0) / totalReps) * 10) / 10
    : 0;
  const avgScore = totalReps
    ? Math.round(reps.reduce((a, r) => a + r.result.score.total, 0) / totalReps)
    : 0;

  return {
    exerciseId: clip.exerciseId,
    rehab: clip.rehab,
    frameCount: clip.frames.length,
    totalReps,
    goodReps,
    avgRomDeg,
    avgScore,
    bestScore,
    faultsByCode,
    reps,
    elapsedMs: Math.round((performance.now() - started) * 100) / 100,
  };
}
