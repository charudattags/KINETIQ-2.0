import type { ExerciseMeta, Metrics, PoseFrame } from '../sdk/types';
import { average, get, JOINT_TRIPLETS, torsoLean, visible, worldAngle } from '../core/geometry';
import { fault, RULES } from '../feedback/rules';
import { BaseAnalyzer, type AnalyzerConfig } from './exerciseBase';

const meta: ExerciseMeta = {
  id: 'kneeExtension',
  name: 'Seated Knee Extension',
  short: 'Knee extension',
  tagline: 'Post-op terminal knee extension',
  description:
    'Post-surgical knee extension assessment: end-range extension, controlled eccentric tempo, and hip compensation watch.',
  joints: ['leftKnee', 'rightKnee', 'leftHip', 'rightHip'],
  targetReps: 10,
  cueLabel: 'Extension set',
};

function measure(frame: PoseFrame): Metrics {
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
  const knee = bothOk
    ? Math.max(leftKnee, rightKnee)
    : leftConf >= rightConf
      ? leftKnee
      : rightKnee;
  return {
    leftKnee,
    rightKnee,
    knee,
    leftHip,
    rightHip,
    hip: average([leftHip, rightHip]),
    torso: torsoLean(frame),
    conf: Math.max(leftConf, rightConf),
  };
}

const config: AnalyzerConfig = {
  meta,
  direction: 'above',
  enter: 135,
  exit: 105,
  minDurationMs: 700,
  minRom: 25,
  confirmFrames: 2,
  signalOf: (m) => (m.conf >= 0.42 && Number.isFinite(m.knee) ? m.knee : null),
  measure,
  targets: (rehab) => ({
    depthTarget: RULES.kneeExtension.extensionTarget(rehab),
    romTarget: 65,
  }),

  liveFaults: (m) => {
    const faults = [];
    if (m.torso > RULES.kneeExtension.torsoLeanMax) {
      faults.push(
        fault(
          'HIP_COMPENSATION',
          'medium',
          'Keep the hip quiet',
          `Trunk leaned ${Math.round(m.torso)}° to borrow extension range. Target: <= ${RULES.kneeExtension.torsoLeanMax}°.`,
          m.torso,
          RULES.kneeExtension.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    return faults;
  },

  evaluateRep: ({ peaks, eccentricMs, rehab }) => {
    const faults = [];
    const target = RULES.kneeExtension.extensionTarget(rehab);
    const max = peaks.knee?.max ?? 0;
    if (max < target) {
      faults.push(
        fault(
          'INCOMPLETE_EXTENSION',
          'high',
          'Squeeze the knee straight',
          `Terminal extension: ${Math.round(max)}°. Target: ${target}°.`,
          max,
          target,
          ['leftKnee', 'rightKnee'],
        ),
      );
    }
    if (eccentricMs < RULES.kneeExtension.minEccentricMs) {
      faults.push(
        fault(
          'TOO_FAST_ECCENTRIC',
          'medium',
          'Lower slowly. Control the descent',
          `Lowering phase took ${(eccentricMs / 1000).toFixed(1)}s. Target: controlled >= ${(RULES.kneeExtension.minEccentricMs / 1000).toFixed(1)}s descent.`,
          eccentricMs,
          RULES.kneeExtension.minEccentricMs,
          ['leftKnee', 'rightKnee'],
          'ms',
        ),
      );
    }
    const torso = peaks.torso?.max ?? 0;
    if (torso > RULES.kneeExtension.torsoLeanMax) {
      faults.push(
        fault(
          'HIP_COMPENSATION',
          'medium',
          'Keep the hip quiet',
          `Trunk lean reached ${Math.round(torso)}° during the rep. Target: <= ${RULES.kneeExtension.torsoLeanMax}°.`,
          torso,
          RULES.kneeExtension.torsoLeanMax,
          ['leftHip', 'rightHip'],
        ),
      );
    }
    return faults;
  },
};

export const kneeExtensionAnalyzer = () => new BaseAnalyzer(config);
export const kneeExtensionMeta = meta;
