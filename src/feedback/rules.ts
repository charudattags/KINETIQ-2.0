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

export const RULES = {
  squat: {
    depthTarget: (rehab: boolean) => (rehab ? 120 : 105),
    romTarget: (rehab: boolean) => (rehab ? 55 : 75),
    torsoLeanMax: 40,
    valgusMax: 0.15,
    hipAsymMax: 0.07,
    kneeAsymMax: 24,
  },
  armRaise: {
    romTarget: (rehab: boolean) => (rehab ? 140 : 155),
    shrugMinRatio: 0.3,
    elbowMinDeg: 150,
    asymMaxDeg: 18,
  },
  kneeExtension: {
    extensionTarget: (rehab: boolean) => (rehab ? 160 : 168),
    torsoLeanMax: 22,
    minEccentricMs: 650,
  },
  lunge: {
    depthTarget: 100,
    romTarget: 65,
    maxFrontKneeForRep: 110,
    torsoLeanMax: 30,
    valgusMax: 0.15,
    overToesMax: 0.55,
  },
} as const;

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
        ? 'Multiple people detected. Leave only one athlete in view.'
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
