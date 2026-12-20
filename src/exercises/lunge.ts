import type { ExerciseMeta, Metrics, PoseFrame } from '../sdk/types';
import { average, get, JOINT_TRIPLETS, torsoLean, valgusRatio, visible, worldAngle } from '../core/geometry';
import { fault, RULES } from '../feedback/rules';
import { BaseAnalyzer, type AnalyzerConfig } from './exerciseBase';

const meta: ExerciseMeta = {
  id: 'lunge',
  name: 'Reverse Lunge',
  short: 'Lunge',
  tagline: 'Single-leg control and knee tracking',
  description:
    'Reverse lunge assessment: front-knee depth, frontal knee tracking over the toes, and upright trunk control.',
  joints: ['leftKnee', 'rightKnee', 'leftHip', 'rightHip', 'leftAnkle', 'rightAnkle'],
  targetReps: 8,
  cueLabel: 'Lunge set',
};

function measure(frame: PoseFrame): Metrics {
  const leftKnee = worldAngle(frame.world, JOINT_TRIPLETS.leftKnee);
  const rightKnee = worldAngle(frame.world, JOINT_TRIPLETS.rightKnee);
  const frontIsLeft = leftKnee < rightKnee;
  const frontKnee = Math.min(leftKnee, rightKnee);
  const frontSide = frontIsLeft ? 'left' : 'right';
  const knee = get(frame.world, frontIsLeft ? 25 : 26);
  const toe = get(frame.world, frontIsLeft ? 31 : 32);
  const ankle = get(frame.world, frontIsLeft ? 27 : 28);
  const footLength = Math.hypot(toe.x - ankle.x, toe.y - ankle.y, toe.z - ankle.z) || 0.2;
  const overToes = (toe.z - knee.z) / footLength;
  return {
    leftKnee,
    rightKnee,
    frontKnee,
    backKnee: Math.max(leftKnee, rightKnee),
    torso: torsoLean(frame),
    valgus: Math.max(valgusRatio(frame, 'left'), valgusRatio(frame, 'right')),
    overToes,
    hip: average([
      worldAngle(frame.world, JOINT_TRIPLETS.leftHip),
      worldAngle(frame.world, JOINT_TRIPLETS.rightHip),
    ]),
    frontLeft: frontIsLeft ? 1 : 0,
    conf: Math.min(
      visible(frame.world, 25, 0) ? get(frame.world, 25).visibility : 0,
      visible(frame.world, 26, 0) ? get(frame.world, 26).visibility : 0,
      visible(frame.world, 27, 0) ? get(frame.world, 27).visibility : 0,
      visible(frame.world, 28, 0) ? get(frame.world, 28).visibility : 0,
    ),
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
  targets: () => ({
    depthTarget: RULES.lunge.depthTarget,
    romTarget: RULES.lunge.romTarget,
  }),

  liveFaults: (m) => {
    const faults = [];
    if (m.torso > RULES.lunge.torsoLeanMax) {
      faults.push(
        fault(
          'TORSO_COLLAPSE',
          'high',
          'Stay tall through the lunge',
          `Trunk leaned ${Math.round(m.torso)}° forward. Stack ribs over pelvis.`,
          m.torso,
          25,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    if (m.valgus > RULES.lunge.valgusMax && m.frontKnee < 150) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Track the knee over the toe',
          `Front knee drifted inward by ${(m.valgus * 100).toFixed(0)}% of hip width.`,
          m.valgus,
          0.08,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    if (m.overToes > RULES.lunge.overToesMax && m.frontKnee < 130) {
      faults.push(
        fault(
          'KNEE_OVER_TOES',
          'medium',
          'Sit back into the lunge',
          'Front knee travelled beyond the toes. Send hips back before descending.',
          m.overToes,
          0.4,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    return faults;
  },

  evaluateRep: ({ peaks }) => {
    const faults = [];
    const min = peaks.frontKnee?.min ?? 180;
    if (min > RULES.lunge.maxFrontKneeForRep) {
      faults.push(
        fault(
          'INCOMPLETE_ROM',
          'medium',
          'Drop into a deeper lunge',
          `Front knee reached ${Math.round(min)}°. Target: 100° or less.`,
          min,
          100,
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
          `Peak trunk lean: ${Math.round(torso)}°. Target: <= 25°.`,
          torso,
          25,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    const valgus = peaks.valgus?.max ?? 0;
    if (valgus > RULES.lunge.valgusMax) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Track the knee over the toe',
          `Peak inward knee travel: ${(valgus * 100).toFixed(0)}% of hip width.`,
          valgus,
          0.08,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    const overToes = peaks.overToes?.max ?? 0;
    if (overToes > RULES.lunge.overToesMax) {
      faults.push(
        fault(
          'KNEE_OVER_TOES',
          'medium',
          'Sit back into the lunge',
          `Front knee travelled ${(overToes * 100).toFixed(0)}% of foot length beyond toes.`,
          overToes,
          0.4,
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
