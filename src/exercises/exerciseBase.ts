import type {
  AnalyzerOutput,
  ExerciseAnalyzer,
  ExerciseMeta,
  FaultCode,
  FaultSpec,
  MetricExtremes,
  Metrics,
  Phase,
  PoseFrame,
  RepResult,
} from '../sdk/types';
import { scoreRep } from '../feedback/score';

export interface RepContext {
  peaks: Record<string, MetricExtremes>;
  startSignal: number;
  minSignal: number;
  maxSignal: number;
  durationMs: number;
  eccentricMs: number;
  rehab: boolean;
  baseline?: Metrics | null;
}

export interface AnalyzerConfig {
  meta: ExerciseMeta;
  /** Enter the active phase when the signal crosses this value. */
  enter: number;
  /** Complete the rep when the signal crosses back past this value. */
  exit: number;
  /** 'below' for flexion-led reps (squat), 'above' for raise-led reps. */
  direction: 'below' | 'above';
  /** Minimum rep duration in ms, guards against jitter/double counting. */
  minDurationMs?: number;
  /** Minimum excursion (deg) from baseline to qualify as a real repetition. */
  minRom?: number;
  /** Consecutive frames past enter/exit required to transition (default 2). */
  confirmFrames?: number;
  signalOf(metrics: Metrics): number | null;
  measure(frame: PoseFrame, rehab: boolean): Metrics;
  liveFaults(metrics: Metrics, rehab: boolean, baseline?: Metrics | null): FaultSpec[];
  evaluateRep(ctx: RepContext): FaultSpec[];
  targets(rehab: boolean): { depthTarget: number; romTarget: number };
}

/**
 * Hysteresis-driven rep state machine with minimum ROM, temporal duration,
 * consecutive-frame debounce, and tracking-loss timeout.
 * Pure TypeScript with zero DOM dependency.
 */
export class BaseAnalyzer implements ExerciseAnalyzer {
  readonly meta: ExerciseMeta;
  private cfg: AnalyzerConfig;

  private phase: Phase = 'idle';
  private repCount = 0;
  private active = false;
  private activeStartedAt = 0;
  private activeStartSignal = 0;
  private baseline = 0;
  private minSignal = 0;
  private maxSignal = 0;
  private prevSignal: number | null = null;
  private nullSince: number | null = null;
  private enterStreak = 0;
  private exitStreak = 0;
  private peaks = new Map<string, MetricExtremes>();
  private faultFrames = new Map<FaultCode, number>();
  private faultSince = new Map<FaultCode, { sinceMs: number; peak: number; peakAtMs: number; spec: FaultSpec }>();
  private lastProgress = 0;
  private lastSignal: number | null = null;
  private peakAtMs = 0;
  private calibrationBaseline: Metrics | null = null;

  constructor(cfg: AnalyzerConfig) {
    this.cfg = cfg;
    this.meta = cfg.meta;
  }

  setCalibration(baseline: Metrics): void {
    this.calibrationBaseline = { ...baseline };
    const restSig = this.cfg.signalOf(baseline);
    if (restSig !== null && Number.isFinite(restSig)) {
      this.baseline = restSig;
    }
  }

  reset(): void {
    this.phase = 'idle';
    this.repCount = 0;
    this.active = false;
    this.activeStartedAt = 0;
    this.activeStartSignal = 0;
    this.baseline = 0;
    this.minSignal = 0;
    this.maxSignal = 0;
    this.prevSignal = null;
    this.nullSince = null;
    this.enterStreak = 0;
    this.exitStreak = 0;
    this.peaks.clear();
    this.faultFrames.clear();
    this.faultSince.clear();
    this.lastProgress = 0;
    this.lastSignal = null;
    this.peakAtMs = 0;
    this.calibrationBaseline = null;
  }

  focusJoints() {
    return this.meta.joints;
  }

  private trackPeaks(metrics: Metrics): void {
    for (const [key, value] of Object.entries(metrics)) {
      if (!Number.isFinite(value)) continue;
      const cur = this.peaks.get(key);
      if (!cur) {
        this.peaks.set(key, { first: value, last: value, min: value, max: value });
      } else {
        cur.last = value;
        cur.min = Math.min(cur.min, value);
        cur.max = Math.max(cur.max, value);
      }
    }
  }

  private updateLiveFaults(specs: FaultSpec[], tMs: number, rehab: boolean): void {
    const seen = new Set<FaultCode>();
    for (const spec of specs) {
      seen.add(spec.code);
      if (this.active) {
        this.faultFrames.set(spec.code, (this.faultFrames.get(spec.code) ?? 0) + 1);
      }
      const existing = this.faultSince.get(spec.code);
      if (!existing) {
        this.faultSince.set(spec.code, {
          sinceMs: tMs,
          peak: spec.measured,
          peakAtMs: tMs,
          spec: { ...spec, message: this.enrich(spec, rehab) },
        });
      } else {
        const worse = spec.target >= spec.measured ? spec.measured < existing.peak : spec.measured > existing.peak;
        if (worse) {
          existing.peak = spec.measured;
          existing.peakAtMs = tMs;
        }
        existing.spec = { ...spec, message: this.enrich(spec, rehab) };
      }
    }
    for (const code of [...this.faultSince.keys()]) {
      if (!seen.has(code)) this.faultSince.delete(code);
    }
  }

  private enrich(spec: FaultSpec, rehab: boolean): string {
    const suffix = rehab ? ' In post-op rehab mode, stay inside a pain-free range.' : '';
    return spec.message + suffix;
  }

  private activeFaults(tMs: number) {
    return [...this.faultSince.values()]
      .filter((f) => tMs - f.sinceMs >= 150)
      .map((f) => ({
        ...f.spec,
        sinceMs: f.sinceMs,
        peak: f.peak,
        peakAtMs: f.peakAtMs,
      }));
  }

  private cancelIncompleteRep(): void {
    this.active = false;
    this.phase = 'idle';
    this.enterStreak = 0;
    this.exitStreak = 0;
    this.lastProgress = 0;
    this.peaks.clear();
    this.faultFrames.clear();
    this.faultSince.clear();
  }

  update(frame: PoseFrame, tMs: number, rehab: boolean): AnalyzerOutput {
    const metrics = this.cfg.measure(frame, rehab);
    const raw = this.cfg.signalOf(metrics);
    const targets = this.cfg.targets(rehab);

    if (raw === null || !Number.isFinite(raw)) {
      if (this.nullSince === null) this.nullSince = tMs;
      // If tracking drops for > 1.1s, abort any open partial rep so returning to frame doesn't trigger a false rep
      if (this.active && tMs - this.nullSince > 1100) {
        this.cancelIncompleteRep();
      }
      this.enterStreak = 0;
      this.exitStreak = 0;
      this.lastSignal = null;
      return {
        phase: this.phase,
        repCount: this.repCount,
        activeFaults: [],
        metrics,
        repProgress: this.lastProgress,
        repStartedAt: this.active ? this.activeStartedAt : null,
        depthTarget: targets.depthTarget,
        signal: null,
      };
    }

    this.nullSince = null;
    const signal = raw;
    this.lastSignal = signal;
    const { enter, exit, direction } = this.cfg;
    const minDuration = this.cfg.minDurationMs ?? 650;
    const minRom = this.cfg.minRom ?? 25;
    const confirmFrames = this.cfg.confirmFrames ?? 2;

    // Adapt exit threshold slightly if user's natural standing baseline sits slightly below nominal exit
    const effectiveExit =
      direction === 'below'
        ? this.baseline > enter + 8
          ? Math.min(exit, Math.max(enter + 6, this.baseline - 6))
          : exit
        : this.baseline > 0 && this.baseline < enter - 8
          ? Math.max(exit, Math.min(enter - 6, this.baseline + 8))
          : exit;

    if (!this.active) {
      if (this.prevSignal === null) this.baseline = signal;
      const inIdleZone = direction === 'below' ? signal >= effectiveExit : signal <= effectiveExit;
      if (inIdleZone) {
        this.baseline = this.baseline === 0 ? signal : this.baseline * 0.85 + signal * 0.15;
      }

      const crossedEnter = direction === 'below' ? signal < enter : signal > enter;
      this.enterStreak = crossedEnter ? this.enterStreak + 1 : 0;

      if (this.enterStreak >= confirmFrames) {
        this.active = true;
        this.enterStreak = 0;
        this.exitStreak = 0;
        this.activeStartedAt = tMs;
        this.activeStartSignal = Math.max(this.baseline, signal);
        if (direction === 'above') this.activeStartSignal = Math.min(this.baseline, signal);
        this.minSignal = signal;
        this.maxSignal = signal;
        this.peakAtMs = tMs;
        this.peaks.clear();
        this.trackPeaks(metrics);
        this.phase = direction === 'below' ? 'descending' : 'ascending';
      } else {
        this.phase = this.phase === 'complete' ? 'complete' : 'idle';
      }
    } else {
      if (direction === 'below' && signal <= this.minSignal + 1) this.peakAtMs = tMs;
      if (direction === 'above' && signal >= this.maxSignal - 1) this.peakAtMs = tMs;
      this.minSignal = Math.min(this.minSignal, signal);
      this.maxSignal = Math.max(this.maxSignal, signal);
      this.trackPeaks(metrics);

      const span = Math.abs(this.activeStartSignal - (direction === 'below' ? this.minSignal : this.maxSignal)) || 1;
      const travelled = Math.abs(signal - this.activeStartSignal);
      this.lastProgress = Math.min(1, travelled / span);

      if (direction === 'below') {
        this.phase = signal <= this.minSignal + 6 ? 'bottom' : 'ascending';
      } else {
        this.phase = signal >= this.maxSignal - 6 ? 'bottom' : 'descending';
      }

      const crossedExit = direction === 'below' ? signal > effectiveExit : signal < effectiveExit;
      this.exitStreak = crossedExit ? this.exitStreak + 1 : 0;

      if (this.exitStreak >= confirmFrames) {
        const durationMs = tMs - this.activeStartedAt;
        const eccentricMs =
          direction === 'above'
            ? Math.max(0, tMs - this.peakAtMs)
            : Math.max(0, this.peakAtMs - this.activeStartedAt);
        const romDeg =
          direction === 'below'
            ? Math.max(0, this.activeStartSignal - this.minSignal)
            : Math.max(0, this.maxSignal - this.activeStartSignal);

        // Discard micro-wobbles or too-brief glitches instead of counting false reps
        if (durationMs < minDuration || romDeg < minRom) {
          this.cancelIncompleteRep();
          this.baseline = signal;
          this.prevSignal = signal;
          return {
            phase: 'idle',
            repCount: this.repCount,
            activeFaults: [],
            metrics,
            repProgress: 0,
            repStartedAt: null,
            depthTarget: targets.depthTarget,
            signal,
          };
        }

        const peaks: Record<string, MetricExtremes> = {};
        for (const [key, value] of this.peaks) peaks[key] = value;

        const rawFaults = this.cfg.evaluateRep({
          peaks,
          startSignal: this.activeStartSignal,
          minSignal: this.minSignal,
          maxSignal: this.maxSignal,
          durationMs,
          eccentricMs,
          rehab,
          baseline: this.calibrationBaseline,
        });
        // Reject single-frame landmark noise on dynamic frontal-plane faults (require >= 2 rep frames)
        const dynamicJitterProne = new Set<FaultCode>(['KNEE_VALGUS', 'ASYMMETRIC_SHIFT', 'KNEE_ASYMMETRY']);
        const faults = rawFaults.filter(
          (f) => !dynamicJitterProne.has(f.code) || (this.faultFrames.get(f.code) ?? 0) >= 2,
        );

        this.repCount += 1;
        this.phase = 'complete';
        this.lastProgress = 1;

        const score = scoreRep({
          exerciseId: this.meta.id,
          faults,
          romDeg,
          romTarget: targets.romTarget,
          peaks,
        });

        const result: RepResult = {
          index: this.repCount,
          exerciseId: this.meta.id,
          startedAt: this.activeStartedAt,
          endedAt: tMs,
          durationMs,
          eccentricMs,
          faults,
          good: faults.length === 0,
          romDeg,
          depthDeg: direction === 'below' ? this.minSignal : this.maxSignal,
          rehab,
          peaks,
          score,
        };

        this.active = false;
        this.enterStreak = 0;
        this.exitStreak = 0;
        this.faultSince.clear();
        this.faultFrames.clear();
        this.peaks.clear();
        this.baseline = signal;
        this.prevSignal = signal;

        return {
          phase: this.phase,
          repCount: this.repCount,
          rep: result,
          activeFaults: [],
          metrics,
          repProgress: 1,
          repStartedAt: null,
          depthTarget: targets.depthTarget,
          signal,
        };
      }
    }

    this.updateLiveFaults(this.cfg.liveFaults(metrics, rehab, this.calibrationBaseline), tMs, rehab);
    this.prevSignal = signal;

    return {
      phase: this.phase,
      repCount: this.repCount,
      activeFaults: this.activeFaults(tMs),
      metrics,
      repProgress: this.lastProgress,
      repStartedAt: this.active ? this.activeStartedAt : null,
      depthTarget: targets.depthTarget,
      signal: this.lastSignal,
    };
  }
}
