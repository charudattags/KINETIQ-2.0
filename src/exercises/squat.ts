import type { ExerciseMeta, Metrics, PoseFrame } from '../sdk/types';
import {
  average,
  get,
  hipAsymmetry,
  JOINT_TRIPLETS,
  pelvisBasis,
  torsoLean,
  valgusRatio,
  visible,
  worldAngle,
} from '../core/geometry';
import { fault, RULES } from '../feedback/rules';
import { BaseAnalyzer, type AnalyzerConfig } from './exerciseBase';

const meta: ExerciseMeta = {
  id: 'squat',
  name: 'Bodyweight Squat',
  short: 'Squat',
  tagline: 'Depth, trunk control, and knee tracking',
  description:
    'Bilateral squat assessment for knee and hip rehab. Tracks flexion depth, forward trunk lean, frontal-plane knee valgus and weight-shift asymmetry.',
  joints: ['leftKnee', 'rightKnee', 'leftHip', 'rightHip', 'leftAnkle', 'rightAnkle'],
  targetReps: 12,
  cueLabel: 'Squat set',
};

function measure(frame: PoseFrame, rehab: boolean): Metrics {
  const leftKnee = worldAngle(frame.world, JOINT_TRIPLETS.leftKnee);
  const rightKnee = worldAngle(frame.world, JOINT_TRIPLETS.rightKnee);
  const leftHip = worldAngle(frame.world, JOINT_TRIPLETS.leftHip);
  const rightHip = worldAngle(frame.world, JOINT_TRIPLETS.rightHip);

  const leftConf = Math.min(
    visible(frame.world, 23, 0) ? get(frame.world, 23).visibility : 0,
    visible(frame.world, 25, 0) ? get(frame.world, 25).visibility : 0,
    visible(frame.world, 27, 0) ? get(frame.world, 27).visibility : 0,
  );
  const rightConf = Math.min(
    visible(frame.world, 24, 0) ? get(frame.world, 24).visibility : 0,
    visible(frame.world, 26, 0) ? get(frame.world, 26).visibility : 0,
    visible(frame.world, 28, 0) ? get(frame.world, 28).visibility : 0,
  );
  const bothOk = leftConf >= 0.42 && rightConf >= 0.42;
  const frontalOk = bothOk && pelvisBasis(frame).frontalScore >= 0.78;
  const knee = bothOk
    ? average([leftKnee, rightKnee])
    : leftConf >= rightConf
      ? leftKnee
      : rightKnee;
  const hip = bothOk
    ? average([leftHip, rightHip])
    : leftConf >= rightConf
      ? leftHip
      : rightHip;
  const conf = Math.max(leftConf, rightConf);
  const vL = valgusRatio(frame, 'left');
  const vR = valgusRatio(frame, 'right');
  const validValgus = [vL, vR].filter((v) => Number.isFinite(v));
  const valgus = validValgus.length && knee < 155 ? Math.max(...validValgus) : Number.NaN;

  return {
    leftKnee,
    rightKnee,
    knee,
    leftHip,
    rightHip,
    hip,
    torso: torsoLean(frame),
    valgus,
    valgusLeft: vL,
    valgusRight: vR,
    asym: frontalOk ? hipAsymmetry(frame) : Number.NaN,
    kneeAsym: frontalOk && knee < 150 ? Math.abs(leftKnee - rightKnee) : Number.NaN,
    depthTarget: RULES.squat.depthTarget(rehab),
    conf,
  };
}

const config: AnalyzerConfig = {
  meta,
  direction: 'below',
  enter: 146,
  exit: 158,
  minDurationMs: 700,
  minRom: 26,
  confirmFrames: 2,
  signalOf: (m) => (m.conf >= 0.42 && Number.isFinite(m.knee) ? m.knee : null),
  measure,
  targets: (rehab) => ({
    depthTarget: RULES.squat.depthTarget(rehab),
    romTarget: RULES.squat.romTarget(rehab),
  }),

  liveFaults: (m) => {
    const faults = [];
    if (Number.isFinite(m.torso) && m.torso > RULES.squat.torsoLeanMax) {
      faults.push(
        fault(
          'TORSO_COLLAPSE',
          'high',
          'Keep your chest tall',
          `Trunk leaned ${Math.round(m.torso)}° forward. Target: stay under ${RULES.squat.torsoLeanMax}°.`,
          m.torso,
          RULES.squat.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    if (Number.isFinite(m.valgus) && m.valgus > RULES.squat.valgusMax) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Press knees out over toes',
          `Knees tracking inward by ${(m.valgus * 100).toFixed(0)}% of hip width. Target: ${(RULES.squat.valgusMax * 100).toFixed(0)}%.`,
          m.valgus,
          RULES.squat.valgusMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    if (Number.isFinite(m.asym) && m.asym > RULES.squat.hipAsymMax) {
      faults.push(
        fault(
          'ASYMMETRIC_SHIFT',
          'medium',
          'Weight evenly through both legs',
          `Hip height differs by ${(m.asym * 100).toFixed(0)}% of shoulder width. Target: ${(RULES.squat.hipAsymMax * 100).toFixed(0)}%.`,
          m.asym,
          RULES.squat.hipAsymMax,
          ['leftHip', 'rightHip'],
          'ratio',
        ),
      );
    }
    if (Number.isFinite(m.kneeAsym) && m.kneeAsym > RULES.squat.kneeAsymMax && m.knee < 150) {
      faults.push(
        fault(
          'KNEE_ASYMMETRY',
          'medium',
          'Bend both knees together',
          `Left and right knee angles differ by ${Math.round(m.kneeAsym)}°. Target: ${RULES.squat.kneeAsymMax}°.`,
          m.kneeAsym,
          RULES.squat.kneeAsymMax,
          ['leftKnee', 'rightKnee'],
        ),
      );
    }
    return faults;
  },

  evaluateRep: ({ peaks, minSignal, rehab }) => {
    const faults = [];
    const depthTarget = RULES.squat.depthTarget(rehab);
    if (minSignal > depthTarget) {
      const shortBy = Math.round(minSignal - depthTarget);
      faults.push(
        fault(
          'SHALLOW_DEPTH',
          'medium',
          `Go lower, drop hips ${shortBy}°`,
          `Depth: ${Math.round(minSignal)}°. Target: ${depthTarget}° or below.`,
          minSignal,
          depthTarget,
          ['leftHip', 'rightHip', 'leftKnee', 'rightKnee'],
        ),
      );
    }
    const torso = peaks.torso?.max ?? 0;
    if (torso > RULES.squat.torsoLeanMax) {
      faults.push(
        fault(
          'TORSO_COLLAPSE',
          'high',
          'Keep your chest tall',
          `Peak trunk lean: ${Math.round(torso)}°. Target: <= ${RULES.squat.torsoLeanMax}°.`,
          torso,
          RULES.squat.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    const valgus = peaks.valgus?.max;
    if (typeof valgus === 'number' && Number.isFinite(valgus) && valgus > RULES.squat.valgusMax) {
      faults.push(
        fault(
          'KNEE_VALGUS',
          'high',
          'Press knees out over toes',
          `Peak inward knee travel: ${(valgus * 100).toFixed(0)}% of hip width. Target: <= ${(RULES.squat.valgusMax * 100).toFixed(0)}%.`,
          valgus,
          RULES.squat.valgusMax,
          ['leftKnee', 'rightKnee'],
          'ratio',
        ),
      );
    }
    const asym = peaks.asym?.max;
    if (typeof asym === 'number' && Number.isFinite(asym) && asym > RULES.squat.hipAsymMax) {
      faults.push(
        fault(
          'ASYMMETRIC_SHIFT',
          'medium',
          'Weight evenly through both legs',
          `Hip height differed by ${(asym * 100).toFixed(0)}% of shoulder width at bottom. Target: <= ${(RULES.squat.hipAsymMax * 100).toFixed(0)}%.`,
          asym,
          RULES.squat.hipAsymMax,
          ['leftHip', 'rightHip'],
          'ratio',
        ),
      );
    }
    const kneeAsym = peaks.kneeAsym?.max;
    if (typeof kneeAsym === 'number' && Number.isFinite(kneeAsym) && kneeAsym > RULES.squat.kneeAsymMax) {
      faults.push(
        fault(
          'KNEE_ASYMMETRY',
          'medium',
          'Bend both knees together',
          `Left and right knee angles differed by ${Math.round(kneeAsym)}° during the rep. Target: <= ${RULES.squat.kneeAsymMax}°.`,
          kneeAsym,
          RULES.squat.kneeAsymMax,
          ['leftKnee', 'rightKnee'],
        ),
      );
    }
    return faults;
  },
};

export const squatAnalyzer = () => new BaseAnalyzer(config);
export const squatMeta = meta;
