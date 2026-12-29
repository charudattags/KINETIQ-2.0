import type { ExerciseMeta, Metrics, PoseFrame } from '../sdk/types';
import { average, get, JOINT_TRIPLETS, shoulderElevation, visible, worldAngle } from '../core/geometry';
import { fault, RULES } from '../feedback/rules';
import { BaseAnalyzer, type AnalyzerConfig } from './exerciseBase';

const meta: ExerciseMeta = {
  id: 'armRaise',
  name: 'Lateral Arm Raise',
  short: 'Arm raise',
  tagline: 'Shoulder abduction with scapular control',
  description:
    'Shoulder mobility and control assessment tracking raise range, elbow position, shoulder settling and left/right symmetry.',
  joints: ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow'],
  targetReps: 10,
  cueLabel: 'Shoulder set',
};

function measure(frame: PoseFrame): Metrics {
  const leftAbd = worldAngle(frame.world, JOINT_TRIPLETS.leftShoulder);
  const rightAbd = worldAngle(frame.world, JOINT_TRIPLETS.rightShoulder);
  const leftElbow = worldAngle(frame.world, JOINT_TRIPLETS.leftElbow);
  const rightElbow = worldAngle(frame.world, JOINT_TRIPLETS.rightElbow);
  const leftConf = Math.min(
    visible(frame.world, 11, 0) ? get(frame.world, 11).visibility : 0,
    visible(frame.world, 13, 0) ? get(frame.world, 13).visibility : 0,
  );
  const rightConf = Math.min(
    visible(frame.world, 12, 0) ? get(frame.world, 12).visibility : 0,
    visible(frame.world, 14, 0) ? get(frame.world, 14).visibility : 0,
  );
  const bothOk = leftConf >= 0.42 && rightConf >= 0.42;
  const abduction = bothOk
    ? average([leftAbd, rightAbd])
    : leftConf >= rightConf
      ? leftAbd
      : rightAbd;
  const conf = Math.max(leftConf, rightConf);
  const singleArmReach = bothOk && Math.min(leftAbd, rightAbd) < 35 && Math.max(leftAbd, rightAbd) > 75;

  return {
    leftAbd,
    rightAbd,
    abduction,
    leftShoulder: leftAbd,
    rightShoulder: rightAbd,
    leftElbow,
    rightElbow,
    elbow: bothOk ? Math.min(leftElbow, rightElbow) : leftConf >= rightConf ? leftElbow : rightElbow,
    shrug: shoulderElevation(frame),
    asym: bothOk ? Math.abs(leftAbd - rightAbd) : Number.NaN,
    singleArmReach: singleArmReach ? 1 : 0,
    conf,
  };
}

const config: AnalyzerConfig = {
  meta,
  direction: 'above',
  enter: 75,
  exit: 42,
  minDurationMs: 650,
  minRom: 38,
  confirmFrames: 2,
  signalOf: (m) =>
    m.conf >= 0.42 && Number.isFinite(m.abduction) && m.singleArmReach !== 1 ? m.abduction : null,
  measure,
  targets: (rehab) => ({
    depthTarget: RULES.armRaise.peakTarget(rehab),
    romTarget: RULES.armRaise.romTarget(rehab),
  }),

  liveFaults: (m, rehab, baseline) => {
    const shrugLimit =
      baseline && Number.isFinite(baseline.shrug)
        ? Math.max(0.22, Math.min(RULES.armRaise.shrugMinRatio, baseline.shrug * 0.78))
        : RULES.armRaise.shrugMinRatio;
    const faults = [];
    if (m.abduction > 60 && Number.isFinite(m.shrug) && m.shrug < shrugLimit) {
      faults.push(
        fault(
          'SHOULDER_SHRUG',
          'medium',
          'Relax your shoulders down',
          'Shoulder girdle is shrugging toward the ear instead of rotating with the arm.',
          m.shrug,
          shrugLimit,
          ['leftShoulder', 'rightShoulder'],
          'ratio',
        ),
      );
    }
    if (m.abduction > 85 && Number.isFinite(m.elbow) && m.elbow < RULES.armRaise.elbowMinDeg) {
      faults.push(
        fault(
          'EXCESSIVE_ELBOW_BEND',
          'medium',
          'Straighten the elbow',
          `Elbow bend is ${Math.round(180 - m.elbow)}° mid-raise. Target: ${RULES.armRaise.elbowMinDeg}° or straighter.`,
          m.elbow,
          RULES.armRaise.elbowMinDeg,
          ['leftElbow', 'rightElbow'],
        ),
      );
    }
    if (m.abduction > 70 && Number.isFinite(m.asym) && m.asym > RULES.armRaise.asymMaxDeg) {
      faults.push(
        fault(
          'ASYMMETRIC_RAISE',
          'medium',
          'Raise both arms together',
          `Left and right abduction differ by ${Math.round(m.asym)}°. Target: <= ${RULES.armRaise.asymMaxDeg}°.`,
          m.asym,
          RULES.armRaise.asymMaxDeg,
          ['leftShoulder', 'rightShoulder'],
        ),
      );
    }
    if (rehab && m.abduction > RULES.armRaise.peakTarget(true)) {
      faults.push(
        fault(
          'INCOMPLETE_ROM',
          'low',
          'Stay inside your safe range',
          `Approaching end range past the ${RULES.armRaise.peakTarget(true)}° post-op cap.`,
          m.abduction,
          RULES.armRaise.peakTarget(true),
          ['leftShoulder', 'rightShoulder'],
        ),
      );
    }
    return faults;
  },

  evaluateRep: ({ peaks, rehab, baseline }) => {
    const target = RULES.armRaise.peakTarget(rehab);
    const shrugLimit =
      baseline && Number.isFinite(baseline.shrug)
        ? Math.max(0.22, Math.min(RULES.armRaise.shrugMinRatio, baseline.shrug * 0.78))
        : RULES.armRaise.shrugMinRatio;
    const faults = [];
    const max = peaks.abduction?.max ?? 0;
    if (max < target) {
      faults.push(
        fault(
          'INCOMPLETE_ROM',
          'medium',
          'Raise a little higher',
          `Peak raise: ${Math.round(max)}°. Target: ${target}°.`,
          max,
          target,
          ['leftShoulder', 'rightShoulder'],
        ),
      );
    }
    const shrug = peaks.shrug?.min;
    if (typeof shrug === 'number' && Number.isFinite(shrug) && shrug < shrugLimit) {
      faults.push(
        fault(
          'SHOULDER_SHRUG',
          'medium',
          'Relax your shoulders down',
          'Shoulder girdle lifted toward the ear during abduction.',
          shrug,
          shrugLimit,
          ['leftShoulder', 'rightShoulder'],
          'ratio',
        ),
      );
    }
    const elbow = peaks.elbow?.min ?? 180;
    if (elbow < RULES.armRaise.elbowMinDeg) {
      faults.push(
        fault(
          'EXCESSIVE_ELBOW_BEND',
          'medium',
          'Straighten the elbow',
          `Elbow flexed to ${Math.round(elbow)}° during the raise. Target: ${RULES.armRaise.elbowMinDeg}° or straighter.`,
          elbow,
          RULES.armRaise.elbowMinDeg,
          ['leftElbow', 'rightElbow'],
        ),
      );
    }
    const asym = peaks.asym?.max;
    if (typeof asym === 'number' && Number.isFinite(asym) && asym > RULES.armRaise.asymMaxDeg) {
      faults.push(
        fault(
          'ASYMMETRIC_RAISE',
          'medium',
          'Raise both arms together',
          `Peak left/right abduction difference: ${Math.round(asym)}°. Target: <= ${RULES.armRaise.asymMaxDeg}°.`,
          asym,
          RULES.armRaise.asymMaxDeg,
          ['leftShoulder', 'rightShoulder'],
        ),
      );
    }
    return faults;
  },
};

export const armRaiseAnalyzer = () => new BaseAnalyzer(config);
export const armRaiseMeta = meta;
