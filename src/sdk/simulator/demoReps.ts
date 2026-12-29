import type { CapturedRep, ExerciseId, FaultCode, Phase, RepResult } from '../types';
import { createAnalyzer } from '../../exercises/registry';
import { MotionRecorder } from '../../core/recorder';
import { buildPose, neutralParams, type BodyParams } from './bodyModel';
import { motionParams } from './syntheticPose';

const CYCLE_MS = 3600;

function demoParams(
  exercise: ExerciseId,
  phase: number,
  faults: FaultCode[],
  rehab: boolean,
  tMs: number,
): BodyParams {
  if (exercise !== 'squat') return motionParams(exercise, phase, faults, rehab, tMs, 0);
  const p = neutralParams();
  p.tMs = tMs;
  p.jitter = 0.003;
  const u = phase < 0.5 ? Math.min(1, phase / 0.42) : Math.max(0, (1 - phase) / 0.38);
  const smooth = u * u * (3 - 2 * u);
  const deep = rehab ? 126 : 110;
  const shallow = rehab ? 139 : 136;
  const target = faults.includes('SHALLOW_DEPTH') ? shallow : deep;
  p.leftKnee = 172 - smooth * (172 - target);
  p.rightKnee = p.leftKnee;
  p.torsoLean = 7 + smooth * (faults.includes('TORSO_COLLAPSE') ? 41 : 5);
  const valgus = faults.includes('KNEE_VALGUS') ? smooth * 0.045 : smooth * 0.004;
  p.valgusL = valgus;
  p.valgusR = faults.includes('ASYMMETRIC_SHIFT') ? 0 : valgus;
  p.abductionL = 16 + smooth * 6;
  p.abductionR = 16 + smooth * 6;
  return p;
}

export interface DemoOptions {
  exercise?: ExerciseId;
  fault?: FaultCode | null;
  rehab?: boolean;
  label?: string;
}

/**
 * Runs a full synthetic repetition through the production analyzer, so demo
 * captures contain the same fault instances and angle telemetry as live reps.
 */
export function makeDemoCapture(opts: DemoOptions = {}): CapturedRep {
  const exercise = opts.exercise ?? 'squat';
  const faults = opts.fault ? [opts.fault] : [];
  const rehab = opts.rehab ?? false;
  const analyzer = createAnalyzer(exercise);
  const recorder = new MotionRecorder(exercise);
  const start = performance.now() - 4000;
  const step = 33;
  const duration = CYCLE_MS * 1.12;
  let result: RepResult | null = null;
  let captured: CapturedRep | null = null;

  for (let t = 0; t <= duration; t += step) {
    const phase = (t % CYCLE_MS) / CYCLE_MS;
    const params = demoParams(exercise, phase, faults, rehab, start + t);
    const { image, world } = buildPose(params);
    const frame = { timestamp: start + t, landmarks: image, world };
    const out = analyzer.update(frame, start + t, rehab);
    const codes = out.activeFaults.map((f) => f.code);
    recorder.push(frame, out.metrics, out.phase as Phase, codes);
    if (out.rep && !result) {
      result = out.rep;
      captured = recorder.capture(out.rep, 'live');
    }
  }

  if (captured) {
    captured.label = opts.label ?? (opts.fault ? faultLabel(opts.fault) : 'Clean reference rep');
    return captured;
  }

  const fallback: RepResult = {
    index: 1,
    exerciseId: exercise,
    startedAt: start,
    endedAt: start + duration,
    durationMs: duration,
    faults: [],
    good: true,
    romDeg: 74,
    depthDeg: 96,
    rehab,
    peaks: {},
    score: { total: 95, romScore: 95, controlScore: 100, symmetryScore: 95, grade: 'clean' },
  };
  const frames = [];
  for (let t = 0; t <= duration; t += step) {
    const phase = (t % CYCLE_MS) / CYCLE_MS;
    const params = demoParams(exercise, phase, faults, rehab, start + t);
    const { image, world } = buildPose(params);
    frames.push({
      t: start + t,
      landmarks: image,
      world,
      angles: { knee: params.leftKnee, torso: params.torsoLean, valgus: params.valgusL },
      phase: 'idle' as Phase,
      faults,
    });
  }
  return {
    id: `demo_${exercise}_${opts.fault ?? 'clean'}`,
    exerciseId: exercise,
    result: fallback,
    frames,
    source: 'live',
    label: opts.label ?? 'Demo repetition',
  };
}

export function faultLabel(code: FaultCode): string {
  const labels: Record<FaultCode, string> = {
    SHALLOW_DEPTH: 'Shallow depth',
    TORSO_COLLAPSE: 'Trunk collapse',
    KNEE_VALGUS: 'Knee valgus',
    ASYMMETRIC_SHIFT: 'Weight shift',
    SHOULDER_SHRUG: 'Shoulder shrug',
    EXCESSIVE_ELBOW_BEND: 'Elbow bend',
    ASYMMETRIC_RAISE: 'Asymmetric raise',
    INCOMPLETE_ROM: 'Incomplete range',
    INCOMPLETE_EXTENSION: 'Incomplete extension',
    TOO_FAST_ECCENTRIC: 'Fast eccentric',
    HIP_COMPENSATION: 'Hip compensation',
    KNEE_OVER_TOES: 'Knee over toes',
    KNEE_ASYMMETRY: 'Knee asymmetry',
  };
  return labels[code];
}
