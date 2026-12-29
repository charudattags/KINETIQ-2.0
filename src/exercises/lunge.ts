import type { ExerciseMeta, Metrics, PoseFrame } from '../sdk/types';
import {
  average,
  dot,
  get,
  JOINT_TRIPLETS,
  pelvisBasis,
  sub,
  torsoLean,
  valgusRatio,
  visible,
  worldAngle,
} from '../core/geometry';
import { fault, RULES } from '../feedback/rules';
import { BaseAnalyzer, type AnalyzerConfig } from './exerciseBase';

const meta: ExerciseMeta = {
  id: 'lunge',
  name: 'Reverse Lunge',
  short: 'Lunge',
  tagline: 'Single-leg control and knee tracking',
  description:
    'Reverse lunge assessment for everyday leg strength: front-knee depth, knee tracking over the toes, and upright trunk control.',
  joints: ['leftKnee', 'rightKnee', 'leftHip', 'rightHip', 'leftAnkle', 'rightAnkle'],
  targetReps: 8,
  cueLabel: 'Lunge set',
};

function measure(frame: PoseFrame): Metrics {
  const leftKnee = worldAngle(frame.world, JOINT_TRIPLETS.leftKnee);
  const rightKnee = worldAngle(frame.world, JOINT_TRIPLETS.rightKnee);
  const leftHip = worldAngle(frame.world, JOINT_TRIPLETS.leftHip);
  const rightHip = worldAngle(frame.world, JOINT_TRIPLETS.rightHip);
  const leftVis = Math.min(get(frame.world, 23).visibility, get(frame.world, 25).visibility, get(frame.world, 27).visibility);
  const rightVis = Math.min(get(frame.world, 24).visibility, get(frame.world, 26).visibility, get(frame.world, 28).visibility);
  const frontIsLeft =
    leftVis >= 0.42 && rightVis >= 0.42 ? leftKnee <= rightKnee : leftVis >= rightVis;
  const frontKnee = frontIsLeft ? leftKnee : rightKnee;
  const frontSide = frontIsLeft ? 'left' : 'right';
  const knee = get(frame.world, frontIsLeft ? 25 : 26);
  const toe = get(frame.world, frontIsLeft ? 31 : 32);
  const ankle = get(frame.world, frontIsLeft ? 27 : 28);
  const footVisible = toe.visibility >= 0.3 && ankle.visibility >= 0.35;
  const footLength = Math.hypot(toe.x - ankle.x, toe.y - ankle.y, toe.z - ankle.z) || 0.2;
  const basis = pelvisBasis(frame);
  const overToes = footVisible ? dot(sub(knee, toe), basis.forward) / footLength : Number.NaN;
  const vL = valgusRatio(frame, 'left');
  const vR = valgusRatio(frame, 'right');
  const validV = [vL, vR].filter((v) => Number.isFinite(v));
  const valgus = validV.length ? Math.max(...validV) : Number.NaN;

  return {
    leftKnee,
    rightKnee,
    leftHip,
    rightHip,
    frontKnee,
    backKnee: frontIsLeft ? rightKnee : leftKnee,
    torso: torsoLean(frame),
    valgus,
    overToes,
    hip: average([leftHip, rightHip]),
    frontLeft: frontIsLeft ? 1 : 0,
    conf: Math.max(leftVis, rightVis),
    frontSide: frontSide === 'left' ? 0 : 1,
  };
}

const config: AnalyzerConfig = {
  meta,
  direction: 'below',
  enter: 140,
  exit: 160,
  minDurationMs: 700,
  minRom: 28,
  confirmFrames: 2,
  signalOf: (m) => (m.conf >= 0.42 && Number.isFinite(m.frontKnee) ? m.frontKnee : null),
  measure,
  targets: (rehab) => ({
    depthTarget: RULES.lunge.depthTarget(rehab),
    romTarget: RULES.lunge.romTarget(rehab),
  }),

  liveFaults: (m) => {
    const faults = [];
    if (m.torso > RULES.lunge.torsoLeanMax) {
      faults.push(
        fault(
          'TORSO_COLLAPSE',
          'high',
          'Stay tall through the lunge',
          `Trunk leaned ${Math.round(m.torso)}° forward. Stack ribs over pelvis. Target: <= ${RULES.lunge.torsoLeanMax}°.`,
          m.torso,
          RULES.lunge.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    if (Number.isFinite(m.valgus) && m.valgus > RULES.lunge.valgusMax && m.frontKnee < 150) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Track the knee over the toe',
          `Front knee drifted inward by ${(m.valgus * 100).toFixed(0)}% of hip width. Target: <= ${(RULES.lunge.valgusMax * 100).toFixed(0)}%.`,
          m.valgus,
          RULES.lunge.valgusMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    if (Number.isFinite(m.overToes) && m.overToes > RULES.lunge.overToesMax && m.frontKnee < 130) {
      faults.push(
        fault(
          'KNEE_OVER_TOES',
          'medium',
          'Sit back into the lunge',
          `Front knee travelled beyond the toes. Target: <= ${(RULES.lunge.overToesMax * 100).toFixed(0)}% of foot length.`,
          m.overToes,
          RULES.lunge.overToesMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    return faults;
  },

  evaluateRep: ({ peaks, rehab }) => {
    const faults = [];
    const depthTarget = RULES.lunge.depthTarget(rehab);
    const min = peaks.frontKnee?.min ?? 180;
    if (min > depthTarget) {
      faults.push(
        fault(
          'INCOMPLETE_ROM',
          'medium',
          'Lower a little deeper',
          `Front knee reached ${Math.round(min)}°. Target: ${depthTarget}° or less.`,
          min,
          depthTarget,
          ['leftKnee', 'rightKnee'],
        ),
      );
    }
    const torso = peaks.torso?.max ?? 0;
    if (torso > RULES.lunge.torsoLeanMax) {
      faults.push(
        fault(
          'TORSO_COLLAPSE',
          'high',
          'Stay tall through the lunge',
          `Peak trunk lean: ${Math.round(torso)}°. Target: <= ${RULES.lunge.torsoLeanMax}°.`,
          torso,
          RULES.lunge.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    const valgus = peaks.valgus?.max;
    if (typeof valgus === 'number' && Number.isFinite(valgus) && valgus > RULES.lunge.valgusMax) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Track the knee over the toe',
          `Peak inward knee travel: ${(valgus * 100).toFixed(0)}% of hip width. Target: <= ${(RULES.lunge.valgusMax * 100).toFixed(0)}%.`,
          valgus,
          RULES.lunge.valgusMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    const overToes = peaks.overToes?.max;
    if (typeof overToes === 'number' && Number.isFinite(overToes) && overToes > RULES.lunge.overToesMax) {
      faults.push(
        fault(
          'KNEE_OVER_TOES',
          'medium',
          'Sit back into the lunge',
          `Front knee travelled ${(overToes * 100).toFixed(0)}% of foot length beyond toes. Target: <= ${(RULES.lunge.overToesMax * 100).toFixed(0)}%.`,
          overToes,
          RULES.lunge.overToesMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    return faults;
  },
};

export const lungeAnalyzer = () => new BaseAnalyzer(config);
export const lungeMeta = meta;
