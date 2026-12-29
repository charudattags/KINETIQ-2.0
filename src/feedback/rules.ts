import type {
  CalibrationState,
  EngineError,
  FaultCode,
  FaultSpec,
  FramingState,
  Metrics,
  PoseFrame,
  Severity,
} from '../sdk/types';
import { average, get } from '../core/geometry';

export function fault(
  code: FaultCode,
  severity: Severity,
  cue: string,
  message: string,
  measured: number,
  target: number,
  joints: FaultSpec['joints'],
  unit: FaultSpec['unit'] = 'deg',
): FaultSpec {
  return { code, severity, cue, message, measured, target, unit, joints };
}

/**
 * Form targets tuned for a general adult home exerciser (not an athlete).
 * Angles are interior joint angles in degrees (180 = straight limb).
 * The `rehab` variant is a gentler conservative range for post-op use.
 */
export const RULES = {
  squat: {
    depthTarget: (rehab: boolean) => (rehab ? 135 : 120),
    romTarget: (rehab: boolean) => (rehab ? 30 : 45),
    torsoLeanMax: 45,
    valgusMax: 0.15,
    hipAsymMax: 0.05,
    kneeAsymMax: 15,
  },
  armRaise: {
    /** Peak abduction angle the arm should reach. */
    peakTarget: (rehab: boolean) => (rehab ? 100 : 130),
    /** Excursion from rest that earns a full ROM score. */
    romTarget: (rehab: boolean) => (rehab ? 80 : 105),
    shrugMinRatio: 0.3,
    elbowMinDeg: 160,
    asymMaxDeg: 15,
  },
  kneeExtension: {
    extensionTarget: (rehab: boolean) => (rehab ? 160 : 168),
    torsoLeanMax: 22,
    minEccentricMs: 700,
  },
  lunge: {
    depthTarget: (rehab: boolean) => (rehab ? 130 : 115),
    romTarget: (rehab: boolean) => (rehab ? 35 : 50),
    torsoLeanMax: 32,
    valgusMax: 0.15,
    overToesMax: 0.5,
  },
} as const;

/** Headline target angle shown during a set (matches the analyzer's threshold). */
export function targetFor(exercise: 'squat' | 'armRaise' | 'kneeExtension' | 'lunge', rehab: boolean): number {
  switch (exercise) {
    case 'squat':
      return RULES.squat.depthTarget(rehab);
    case 'armRaise':
      return RULES.armRaise.peakTarget(rehab);
    case 'kneeExtension':
      return RULES.kneeExtension.extensionTarget(rehab);
    case 'lunge':
      return RULES.lunge.depthTarget(rehab);
  }
}

export function assessFraming(frame: PoseFrame): { framing: FramingState; confidence: number } {
  const nose = get(frame.landmarks, 0);
  const leftAnkle = get(frame.landmarks, 27);
  const rightAnkle = get(frame.landmarks, 28);
  const poseOk = nose.visibility > 0.4;
  const anklesOk =
    leftAnkle.visibility > 0.35 &&
    rightAnkle.visibility > 0.35 &&
    leftAnkle.y < 0.985 &&
    rightAnkle.y < 0.985;
  const framing: FramingState = !poseOk ? 'no-pose' : anklesOk ? 'ok' : 'step-back';
  const confidence = average(
    [11, 12, 23, 24, 25, 26, 27, 28].map((i) => frame.landmarks[i]?.visibility ?? 0),
  );
  return { framing, confidence };
}

export function assessEnvironmentWarnings(opts: {
  peopleCount: number;
  brightness: number | null;
  confidence: number;
  webglFallback: boolean;
}): EngineError[] {
  const warnings: EngineError[] = [];
  if (opts.peopleCount > 1) {
    warnings.push({
      code: 'MULTIPLE_PEOPLE',
      title: 'Multiple people in frame',
      message: `${opts.peopleCount} people detected. Keep only one person in camera view for accurate joint tracking.`,
      recoverable: true,
      action: 'Clear background',
    });
  }
  const lowLuma = opts.brightness !== null && opts.brightness < 0.16;
  const lowVis = opts.peopleCount > 0 && opts.confidence < 0.32;
  if (lowLuma || lowVis) {
    warnings.push({
      code: 'LOW_LIGHT',
      title: 'Low light or low contrast',
      message: 'Increase room lighting or face a light source so all 33 body landmarks track reliably.',
      recoverable: true,
      action: 'Adjust lighting',
    });
  }
  if (opts.webglFallback) {
    warnings.push({
      code: 'WEBGL_UNAVAILABLE',
      title: 'Running on CPU fallback',
      message: 'WebGL GPU acceleration is unavailable in this browser. Inference fell back to CPU WASM.',
      recoverable: true,
      action: 'Use lite model',
    });
  }
  return warnings;
}

const CALIBRATION_HOLD_MS = 1400;

export class CalibrationTracker {
  private stableSince: number | null = null;
  private lockedState: CalibrationState | null = null;
  private samples: Metrics[] = [];

  reset(): void {
    this.stableSince = null;
    this.lockedState = null;
    this.samples = [];
  }

  get state(): CalibrationState {
    return (
      this.lockedState ?? {
        status: 'uncalibrated',
        progress: 0,
        bodyVisible: false,
        lightingOk: true,
        singlePerson: true,
        baseline: {},
        message: 'Step into frame with head and ankles visible to lock baseline.',
      }
    );
  }

  update(
    frame: PoseFrame | null,
    metrics: Metrics,
    nowMs: number,
    opts: { peopleCount: number; brightness: number | null },
  ): CalibrationState {
    if (this.lockedState) return this.lockedState;

    const singlePerson = opts.peopleCount <= 1;
    const lightingOk = opts.brightness === null || opts.brightness >= 0.16;

    if (!frame) {
      this.stableSince = null;
      this.samples = [];
      return {
        status: 'checking',
        progress: 0,
        bodyVisible: false,
        lightingOk,
        singlePerson,
        baseline: {},
        message: !lightingOk
          ? 'Scene is too dark. Improve lighting so pose landmarks lock in.'
          : 'Waiting for full body in frame.',
      };
    }

    const { framing, confidence } = assessFraming(frame);
    const bodyVisible = framing === 'ok' && confidence >= 0.5;
    const kneesLevel = !Number.isFinite(metrics.knee) || metrics.knee >= 135;

    if (!bodyVisible || !singlePerson || !lightingOk || !kneesLevel) {
      this.stableSince = null;
      this.samples = [];
      const message = !singlePerson
        ? 'Multiple people detected. Leave only one person in view.'
        : !lightingOk
          ? 'Low light detected. Face a brighter light source.'
          : framing === 'step-back'
            ? 'Step back until head and both ankles are inside the frame.'
            : !kneesLevel
              ? 'Stand upright with straight legs to lock baseline.'
              : 'Stand upright facing the camera to calibrate.';
      return {
        status: 'checking',
        progress: 0,
        bodyVisible,
        lightingOk,
        singlePerson,
        baseline: {},
        message,
      };
    }

    if (this.stableSince === null) this.stableSince = nowMs;
    this.samples.push(metrics);
    const elapsed = nowMs - this.stableSince;
    const progress = Math.min(1, elapsed / CALIBRATION_HOLD_MS);

    if (progress < 1) {
      return {
        status: 'checking',
        progress,
        bodyVisible: true,
        lightingOk: true,
        singlePerson: true,
        baseline: {},
        message: 'Hold standing posture to lock baseline angles…',
      };
    }

    // Require low posture drift during hold window before locking
    const kneeVals = this.samples.map((m) => m.knee).filter((v) => Number.isFinite(v));
    if (kneeVals.length > 4 && Math.max(...kneeVals) - Math.min(...kneeVals) > 18) {
      this.stableSince = nowMs;
      this.samples = [metrics];
      return {
        status: 'checking',
        progress: 0,
        bodyVisible: true,
        lightingOk: true,
        singlePerson: true,
        baseline: {},
        message: 'Hold still briefly to lock baseline…',
      };
    }

    const baseline: Record<string, number> = {};
    const keys = new Set(this.samples.flatMap((m) => Object.keys(m)));
    for (const key of keys) {
      const vals = this.samples.map((m) => m[key]).filter((v) => Number.isFinite(v));
      if (vals.length) baseline[key] = Math.round(average(vals) * 10) / 10;
    }

    this.lockedState = {
      status: 'locked',
      progress: 1,
      bodyVisible: true,
      lightingOk: true,
      singlePerson: true,
      baseline,
      message: 'Baseline locked. Begin your set.',
    };
    return this.lockedState;
  }
}
