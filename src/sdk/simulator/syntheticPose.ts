import type { ExerciseId, FaultCode, PoseFrame } from '../types';
import { buildPose, neutralParams, repPhase, type BodyParams } from './bodyModel';

const CYCLES: Record<ExerciseId, number> = {
  squat: 3600,
  armRaise: 3200,
  kneeExtension: 3000,
  lunge: 3800,
};

const FAULT_ROTATION: Record<ExerciseId, FaultCode[][]> = {
  squat: [
    [],
    ['SHALLOW_DEPTH'],
    ['TORSO_COLLAPSE'],
    ['KNEE_VALGUS'],
    ['SHALLOW_DEPTH', 'TORSO_COLLAPSE'],
  ],
  armRaise: [[], ['INCOMPLETE_ROM'], ['SHOULDER_SHRUG'], ['EXCESSIVE_ELBOW_BEND']],
  kneeExtension: [[], ['INCOMPLETE_EXTENSION'], ['HIP_COMPENSATION'], ['TOO_FAST_ECCENTRIC']],
  lunge: [[], ['TORSO_COLLAPSE'], ['KNEE_VALGUS'], ['KNEE_OVER_TOES']],
};

export function faultPattern(exercise: ExerciseId, repIndex: number): FaultCode[] {
  const rotation = FAULT_ROTATION[exercise];
  return rotation[Math.abs(repIndex) % rotation.length];
}

export interface MotionProfile {
  params: BodyParams;
  fault: FaultCode | null;
}

/** Full-body parameters for one exercise at a given phase (0..1) and fault set. */
export function motionParams(
  exercise: ExerciseId,
  phase: number,
  faults: FaultCode[],
  rehab: boolean,
  tMs: number,
  reps: number,
): BodyParams {
  const params = neutralParams();
  params.tMs = tMs;
  params.jitter = 0.0035;
  const has = (c: FaultCode) => faults.includes(c);
  const adjustedPhase =
    has('TOO_FAST_ECCENTRIC') && phase > 0.45
      ? Math.min(1, 0.45 + (phase - 0.45) * 2.4)
      : phase;
  const u = repPhase(adjustedPhase);

  switch (exercise) {
    case 'squat': {
      const deep = rehab ? 126 : 110;
      const shallow = rehab ? 139 : 136;
      const target = has('SHALLOW_DEPTH') ? shallow : deep;
      params.leftKnee = 172 - u * (172 - target);
      params.rightKnee = 172 - u * (172 - target);
      if (has('ASYMMETRIC_SHIFT')) params.rightKnee = params.leftKnee + 26;
      params.torsoLean = 7 + u * (has('TORSO_COLLAPSE') ? 41 : 5);
      const valgus = has('KNEE_VALGUS') ? u * 0.045 : u * 0.004;
      params.valgusL = valgus;
      params.valgusR = valgus;
      params.kneeOverToes = u * 0.03;
      params.abductionL = 16 + u * 6;
      params.abductionR = 16 + u * 6;
      break;
    }
    case 'armRaise': {
      const peak = has('INCOMPLETE_ROM') ? (rehab ? 85 : 112) : rehab ? 110 : 140;
      const phi = 14 + u * (peak - 14);
      params.abductionL = phi;
      params.abductionR = has('ASYMMETRIC_RAISE') ? phi - 26 : phi;
      params.elbowBend = has('EXCESSIVE_ELBOW_BEND') ? 118 + (1 - u) * 40 : 176;
      params.shrug = has('SHOULDER_SHRUG') ? u * 0.095 : 0;
      params.leftKnee = 174;
      params.rightKnee = 174;
      params.torsoLean = 4;
      break;
    }
    case 'kneeExtension': {
      const peak = has('INCOMPLETE_EXTENSION') ? (rehab ? 148 : 152) : 174;
      const knee = 94 + u * (peak - 94);
      params.leftKnee = knee;
      params.rightKnee = has('HIP_COMPENSATION') ? knee - 8 : knee - 2;
      params.seat = 0.55;
      params.torsoLean = has('HIP_COMPENSATION') ? 22 + u * 8 : 12;
      params.abductionL = 22;
      params.abductionR = 22;
      params.elbowBend = 172;
      break;
    }
    case 'lunge': {
      const target = rehab ? 122 : 108;
      const knee = 168 - u * (168 - target);
      params.leftKnee = knee;
      params.rightKnee = knee + 14;
      params.torsoLean = 6 + u * (has('TORSO_COLLAPSE') ? 34 : 4);
      const valgus = has('KNEE_VALGUS') ? u * 0.045 : u * 0.003;
      params.valgusL = valgus;
      params.valgusR = 0;
      params.kneeOverToes = has('KNEE_OVER_TOES') ? u * 0.32 : u * 0.03;
      params.abductionL = 20;
      params.abductionR = 20;
      break;
    }
  }

  void reps;
  return params;
}

export class SyntheticPoseSource {
  private startedAt: number;
  private exercise: ExerciseId;
  private rehab: boolean;
  private frames = 0;

  constructor(exercise: ExerciseId, rehab: boolean, startedAt = performance.now()) {
    this.exercise = exercise;
    this.rehab = rehab;
    this.startedAt = startedAt;
  }

  setExercise(exercise: ExerciseId): void {
    this.exercise = exercise;
    this.startedAt = performance.now();
  }

  setRehab(rehab: boolean): void {
    this.rehab = rehab;
    this.startedAt = performance.now();
  }

  get repIndex(): number {
    const cycle = CYCLES[this.exercise];
    return Math.floor((performance.now() - this.startedAt) / cycle);
  }

  next(tMs: number): PoseFrame {
    const cycle = CYCLES[this.exercise];
    const elapsed = tMs - this.startedAt;
    const index = Math.floor(elapsed / cycle);
    const phase = (elapsed % cycle) / cycle;
    const faults = faultPattern(this.exercise, index);
    const params = motionParams(this.exercise, phase, faults, this.rehab, tMs, index);
    this.frames += 1;
    const { image, world } = buildPose(params);
    return { timestamp: tMs, landmarks: image, world };
  }
}
