import { openCamera, stopCamera } from '../core/camera';
import { FpsTracker } from '../core/fps';
import { dist, get, mid } from '../core/geometry';
import { planVideoSampleTimes, planAdaptiveRemaining } from '../core/videoPacing';
import { PoseEngine, type ModelQuality } from '../core/poseEngine';
import { MotionRecorder } from '../core/recorder';
import { PoseSmoother } from '../core/smoothing';
import { createAnalyzer } from '../exercises/registry';
import { LiveCoach } from '../feedback/coach';
import { assessEnvironmentWarnings, assessFraming, CalibrationTracker, targetFor } from '../feedback/rules';
import { VoiceCoach } from '../feedback/voice';
import { correctFrame, planFromCapture, type CorrectionPlan } from './replay/correctiveKinematics';
import { SyntheticPoseSource } from './simulator/syntheticPose';
import { TypedEventEmitter } from './events';
import type {
  CalibrationState,
  CapturedRep,
  ChronoExposure,
  EngineError,
  ExerciseId,
  FaultCode,
  JointKey,
  Landmark,
  LandmarkClip,
  LiveSnapshot,
  Metrics,
  MotionTier,
  PoseFrame,
  SessionStatus,
  SourceMode,
} from './types';

export interface RenderState {
  frame: PoseFrame | null;
  metrics: Metrics;
  focus: JointKey[];
  faults: FaultCode[];
  /** Joints involved in the currently active fault(s); used for highlighting and arc color. */
  faultJoints: JointKey[];
  chrono: ChronoExposure[];
  ghost?: Landmark[];
  videoWidth: number;
  videoHeight: number;
  tier: MotionTier;
}

export interface KinetiqEvents {
  snapshot: LiveSnapshot;
  frame: RenderState;
  rep: CapturedRep;
  error: EngineError;
  tier: MotionTier;
  calibration: CalibrationState;
  status: SessionStatus;
  videoEnded: LandmarkClip;
}

export function initialSnapshot(exercise: ExerciseId = 'squat', bestScore = 0): LiveSnapshot {
  return {
    status: 'idle',
    error: null,
    warnings: [],
    mode: 'camera',
    tracking: false,
    phase: 'idle',
    reps: 0,
    metrics: {},
    activeFaults: [],
    cue: null,
    telemetry: {
      fps: 0,
      poseFps: 0,
      droppedFrames: 0,
      latencyMs: 0,
      landmarks: 0,
      confidence: 0,
      delegate: '–',
      model: 'full',
      mode: 'camera',
      inference: 'synthetic',
      peopleCount: 0,
      brightness: null,
      tier: 'cinematic',
    },
    framing: 'no-pose',
    calibration: {
      status: 'uncalibrated',
      progress: 0,
      bodyVisible: false,
      lightingOk: true,
      singlePerson: true,
      baseline: {},
      message: 'Step into frame with head and ankles visible to lock baseline.',
    },
    depthTarget: targetFor(exercise, false),
    repProgress: 0,
    videoAnalysis: null,
    lastRep: null,
    bestScore,
  };
}

type VideoWithRVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: { presentedFrames?: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * KINETIQ SDK Browser Session Engine.
 * Runs ONLY the Pose Loop (via requestVideoFrameCallback with rAF fallback)
 * and emits state/frames for a completely decoupled UI render loop.
 * Contains zero Canvas/DOM rendering logic.
 */
export class KinetiqSession {
  readonly events = new TypedEventEmitter<KinetiqEvents>();

  private video: HTMLVideoElement;
  private poseEngine = new PoseEngine();
  private smoother = new PoseSmoother(1.2, 0.015);
  private fps = new FpsTracker();
  private coach = new LiveCoach();
  private voice = new VoiceCoach();
  private calibration = new CalibrationTracker();
  private analyzer;
  private recorder: MotionRecorder;
  private exercise: ExerciseId;

  private rehab = false;
  private quality: ModelQuality = 'full';
  private source: SourceMode = 'camera';
  private tier: MotionTier = 'cinematic';
  private autoTier = true;
  private sim: SyntheticPoseSource | null = null;
  private clip: LandmarkClip | null = null;
  private clipIndex = 0;
  private stream: MediaStream | null = null;
  private videoObjectUrl: string | null = null;

  private running = false;
  private calibrating = false;
  private rvfcHandle = 0;
  private rafHandle = 0;
  private lastSimFrame = 0;
  private lastDetectedAt = 0;
  private lastPresentedFrames: number | null = null;
  private runToken = 0;
  private videoAbort = false;
  private lastFrame: PoseFrame | null = null;
  private lastMetrics: Metrics = {};
  private lastActiveFaults: FaultCode[] = [];
  private snapshot: LiveSnapshot;
  private lastEmit = 0;
  private bestScore = 0;

  private ghostCapture: CapturedRep | null = null;
  private ghostPlan: CorrectionPlan | null = null;

  constructor(opts: {
    video: HTMLVideoElement;
    exercise: ExerciseId;
    bestHistoricalScore?: number;
  }) {
    this.video = opts.video;
    this.exercise = opts.exercise;
    this.bestScore = opts.bestHistoricalScore ?? 0;
    this.analyzer = createAnalyzer(opts.exercise);
    this.recorder = new MotionRecorder(opts.exercise);
    this.snapshot = initialSnapshot(opts.exercise, this.bestScore);
  }

  getSnapshot(): LiveSnapshot {
    return this.snapshot;
  }

  getRenderState(): RenderState {
    const ghost = this.lastFrame ? this.ghostLandmarks(this.lastFrame) : undefined;
    const faultJoints = [...new Set(this.snapshot.activeFaults.flatMap((f) => f.joints))];
    return {
      frame: this.lastFrame,
      metrics: this.lastMetrics,
      focus: this.analyzer.focusJoints(),
      faults: this.lastActiveFaults,
      faultJoints,
      chrono: this.recorder.chronoTrail(),
      ghost,
      videoWidth: this.source === 'camera' || this.source === 'video' ? this.video.videoWidth || 1280 : 1280,
      videoHeight: this.source === 'camera' || this.source === 'video' ? this.video.videoHeight || 720 : 720,
      tier: this.tier,
    };
  }

  exportClip(note?: string): LandmarkClip {
    return this.recorder.exportClip(this.rehab, Math.max(15, this.fps.fps || 30), note, this.source);
  }

  private emitSnapshot(patch: Partial<LiveSnapshot> = {}, force = false): void {
    const prevStatus = this.snapshot.status;
    this.snapshot = { ...this.snapshot, ...patch };
    if (patch.status && patch.status !== prevStatus) {
      this.events.emit('status', patch.status);
    }
    const now = performance.now();
    if (!force && now - this.lastEmit < 110) return;
    this.lastEmit = now;
    this.events.emit('snapshot', this.snapshot);
  }

  setExercise(exercise: ExerciseId): void {
    if (exercise === this.exercise) return;
    this.exercise = exercise;
    this.resetAssessment();
    this.emitSnapshot(
      {
        depthTarget: targetFor(exercise, this.rehab),
      },
      true,
    );
  }

  resetAssessment(): void {
    this.analyzer = createAnalyzer(this.exercise);
    this.recorder.setExercise(this.exercise);
    this.smoother.reset();
    this.coach.reset();
    this.calibration.reset();
    this.sim?.setExercise(this.exercise);
    this.lastFrame = null;
    this.lastMetrics = {};
    this.lastActiveFaults = [];
    this.lastPresentedFrames = null;
    this.emitSnapshot(
      {
        reps: 0,
        phase: 'idle',
        cue: null,
        activeFaults: [],
        metrics: {},
        lastRep: null,
        repProgress: 0,
        depthTarget: targetFor(this.exercise, this.rehab),
        videoAnalysis: null,
        calibration: this.calibration.state,
      },
      true,
    );
  }

  setRehab(rehab: boolean): void {
    this.rehab = rehab;
    this.sim?.setRehab(rehab);
    this.emitSnapshot({ depthTarget: targetFor(this.exercise, rehab) }, true);
  }

  setVoice(enabled: boolean): void {
    this.voice.setEnabled(enabled);
  }

  setMotionTier(tier: MotionTier, lockManual = true): void {
    this.tier = tier;
    if (lockManual) this.autoTier = false;
    this.events.emit('tier', tier);
    this.emitSnapshot({ telemetry: { ...this.snapshot.telemetry, tier } }, true);
  }

  setAutoTier(auto: boolean): void {
    this.autoTier = auto;
  }

  setGhost(capture: CapturedRep | null): void {
    this.ghostCapture = capture;
    this.ghostPlan = capture ? planFromCapture(capture) : null;
  }

  async setModelQuality(quality: ModelQuality): Promise<void> {
    if (this.quality === quality) return;
    this.quality = quality;
    if (!this.running || (this.source !== 'camera' && this.source !== 'video')) return;
    if (this.snapshot.status === 'analyzing') return;
    this.emitSnapshot({ status: 'starting' }, true);
    try {
      await this.poseEngine.init(quality);
      this.emitSnapshot(
        {
          status: this.calibrating ? 'calibrating' : 'ready',
          telemetry: {
            ...this.snapshot.telemetry,
            model: quality,
            delegate: this.poseEngine.delegate,
            inference: this.poseEngine.delegate === 'GPU' ? 'wasm-gpu' : 'wasm-cpu',
          },
        },
        true,
      );
    } catch {
      const err = this.poseEngine.lastError;
      if (err) {
        this.events.emit('error', err);
        this.emitSnapshot({ status: 'error', error: err }, true);
      }
    }
  }

  skipCalibration(): void {
    if (!this.running) return;
    this.calibrating = false;
    this.analyzer.reset();
    this.recorder.clear();
    this.emitSnapshot(
      {
        status: 'ready',
        calibration: {
          ...this.snapshot.calibration,
          status: 'locked',
          progress: 1,
          message: 'Calibration skipped. Tracking live.',
        },
      },
      true,
    );
  }

  recalibrate(): void {
    if (!this.running) return;
    this.calibrating = true;
    this.calibration.reset();
    this.analyzer.reset();
    this.recorder.clear();
    this.emitSnapshot(
      {
        status: 'calibrating',
        reps: 0,
        phase: 'idle',
        cue: null,
        activeFaults: [],
        calibration: this.calibration.state,
      },
      true,
    );
  }

  private stopPoseLoop(): void {
    this.running = false;
    const vid = this.video as VideoWithRVFC;
    if (this.rvfcHandle && vid.cancelVideoFrameCallback) {
      vid.cancelVideoFrameCallback(this.rvfcHandle);
    }
    this.rvfcHandle = 0;
    if (this.rafHandle) cancelAnimationFrame(this.rafHandle);
    this.rafHandle = 0;
  }

  private schedulePoseTick(): void {
    if (!this.running) return;
    const vid = this.video as VideoWithRVFC;
    if (this.source === 'camera' && typeof vid.requestVideoFrameCallback === 'function') {
      this.rvfcHandle = vid.requestVideoFrameCallback((now, metadata) => {
        const presented = metadata?.presentedFrames;
        if (typeof presented === 'number') {
          if (this.lastPresentedFrames !== null && presented > this.lastPresentedFrames + 1) {
            this.fps.markDropped(presented - this.lastPresentedFrames - 1);
          }
          this.lastPresentedFrames = presented;
        }
        this.poseTick(now);
      });
    } else {
      this.rafHandle = requestAnimationFrame((now) => {
        this.poseTick(now);
      });
    }
  }

  private clearVideoSource(): void {
    if (this.videoObjectUrl) {
      URL.revokeObjectURL(this.videoObjectUrl);
      this.videoObjectUrl = null;
    }
    if (this.video.hasAttribute('src')) {
      this.video.pause();
      this.video.playbackRate = 1.0;
      this.video.removeAttribute('src');
      this.video.load();
    }
  }

  async startCamera(opts: { calibrate?: boolean } = {}): Promise<void> {
    this.stopPoseLoop();
    this.runToken += 1;
    this.videoAbort = true;
    this.lastPresentedFrames = null;
    this.clearVideoSource();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.sim = null;
    this.clip = null;
    this.fps.reset();
    this.calibrating = opts.calibrate ?? true;
    this.emitSnapshot({ status: 'starting', error: null, warnings: [], mode: 'camera', videoAnalysis: null }, true);

    const cam = await openCamera(this.video);
    if (cam.error || !cam.stream) {
      this.events.emit('error', cam.error!);
      this.emitSnapshot({ status: 'error', error: cam.error!, tracking: false }, true);
      return;
    }

    this.stream = cam.stream;
    this.source = 'camera';

    try {
      await this.poseEngine.init(this.quality);
    } catch {
      stopCamera(this.stream, this.video);
      this.stream = null;
      const err = this.poseEngine.lastError ?? {
        code: 'MODEL_LOAD_FAILED',
        title: 'Model failed to load',
        message: 'Could not initialize MediaPipe PoseLandmarker.',
        recoverable: true,
        action: 'Retry',
      };
      this.events.emit('error', err);
      this.emitSnapshot({ status: 'error', error: err, tracking: false }, true);
      return;
    }

    this.resetAssessment();
    this.running = true;
    const initialStatus: SessionStatus = this.calibrating ? 'calibrating' : 'ready';
    this.emitSnapshot(
      {
        status: initialStatus,
        mode: 'camera',
        error: null,
        telemetry: {
          ...this.snapshot.telemetry,
          delegate: this.poseEngine.delegate,
          model: this.poseEngine.quality,
          mode: 'camera',
          inference: this.poseEngine.delegate === 'GPU' ? 'wasm-gpu' : 'wasm-cpu',
        },
      },
      true,
    );
    this.schedulePoseTick();
  }

  async startVideoFile(
    source: File | string,
    opts: { loop?: boolean; note?: string } = {},
  ): Promise<void> {
    this.stopPoseLoop();
    const runToken = (this.runToken += 1);
    this.videoAbort = true;
    this.clearVideoSource();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.sim = null;
    this.clip = null;
    this.fps.reset();
    this.calibrating = false;
    this.resetAssessment();
    this.emitSnapshot({ status: 'starting', error: null, warnings: [], mode: 'video', videoAnalysis: null }, true);

    try {
      const url = typeof source === 'string' ? source : URL.createObjectURL(source);
      if (typeof source !== 'string') this.videoObjectUrl = url;

      this.video.srcObject = null;
      this.video.src = url;
      this.video.muted = true;
      this.video.loop = false;
      this.video.playsInline = true;
      this.video.preload = 'auto';

      await new Promise<void>((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('Could not decode video file. Use an H.264 MP4 or WebM file.'));
        };
        const cleanup = () => {
          this.video.removeEventListener('loadeddata', onReady);
          this.video.removeEventListener('error', onErr);
        };
        if (this.video.readyState >= 2) {
          resolve();
          return;
        }
        this.video.addEventListener('loadeddata', onReady);
        this.video.addEventListener('error', onErr);
      });

      await this.poseEngine.init(this.quality);
      if (runToken !== this.runToken) return;

      this.source = 'video';
      this.video.pause();
      this.running = true;
      this.videoAbort = false;
      const durationMs = Math.max(
        1,
        Math.round((Number.isFinite(this.video.duration) ? this.video.duration : 0) * 1000),
      );
      this.emitSnapshot(
        {
          status: 'analyzing',
          mode: 'video',
          error: null,
          tracking: true,
          videoAnalysis: { done: 0, total: 0 },
          telemetry: {
            ...this.snapshot.telemetry,
            delegate: this.poseEngine.delegate,
            model: this.poseEngine.quality,
            mode: 'video',
            inference: this.poseEngine.delegate === 'GPU' ? 'wasm-gpu' : 'wasm-cpu',
          },
        },
        true,
      );
      void this.analyzeVideo(
        durationMs,
        opts.note ?? (typeof source === 'string' ? source : source.name),
        runToken,
      );
    } catch (err) {
      this.clearVideoSource();
      this.running = false;
      const engineErr: EngineError =
        this.poseEngine.lastError ?? {
          code: 'MODEL_LOAD_FAILED',
          title: 'Video analysis failed',
          message: err instanceof Error ? err.message : 'Could not analyze video file.',
          recoverable: true,
          action: 'Choose another file',
        };
      this.events.emit('error', engineErr);
      this.emitSnapshot({ status: 'error', error: engineErr, tracking: false, videoAnalysis: null }, true);
    }
  }

  private awaitSeek(timeSec: number, token: number): Promise<boolean> {
    const video = this.video;
    return new Promise((resolve) => {
      const maxTime = Number.isFinite(video.duration) ? video.duration : timeSec;
      const target = Math.max(0, Math.min(timeSec, maxTime));
      if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) {
        resolve(token === this.runToken);
        return;
      }
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('error', onError);
        clearTimeout(timer);
        resolve(ok && token === this.runToken);
      };
      const onSeeked = () => finish(true);
      const onError = () => finish(false);
      const timer = setTimeout(() => finish(false), 3000);
      video.addEventListener('seeked', onSeeked);
      video.addEventListener('error', onError);
      try {
        video.currentTime = target;
      } catch {
        finish(false);
      }
    });
  }

  /**
   * Offline video analysis: seeks frame-by-frame, so inference latency never
   * strands the clip (no dropped frames, deterministic sample spacing) and
   * re-plans sampling once CPU latency is known.
   */
  private async analyzeVideo(durationMs: number, note: string | undefined, token: number): Promise<void> {
    let times = planVideoSampleTimes(durationMs, 30);
    if (!times.length) times = [0];
    let total = times.length;
    let done = 0;
    const latencies: number[] = [];
    let replanned = false;
    let index = 0;

    while (index < times.length) {
      if (token !== this.runToken || this.videoAbort) return;
      const tMs = times[index];
      const seeked = await this.awaitSeek(tMs / 1000, token);
      if (!seeked) return;

      const started = performance.now();
      const detected = this.poseEngine.detect(this.video, Math.max(1, Math.round(tMs)));
      const took = performance.now() - started;
      latencies.push(took);
      this.fps.tick(performance.now(), took);

      if (detected.frame) {
        const rawFrame: PoseFrame = { ...detected.frame, timestamp: tMs };
        const smoothed = this.smoother.filter(rawFrame, tMs / 1000);
        this.ingestFrame(smoothed, tMs, {
          peopleCount: detected.peopleCount,
          brightness: detected.brightness,
        });
      }

      done += 1;
      index += 1;

      if (!replanned && done >= 4 && index < times.length) {
        replanned = true;
        // Ignore the first frame: it pays MediaPipe/XNNPACK warm-up cost.
        const steady = latencies.slice(1);
        const avg = steady.reduce((a, b) => a + b, 0) / Math.max(1, steady.length);
        if (avg > 45) {
          const remaining = planAdaptiveRemaining({ fromMs: times[index], durationMs, avgLatencyMs: avg });
          times = [...times.slice(0, index), ...remaining];
          total = times.length;
        }
      }

      this.emitSnapshot({ videoAnalysis: { done, total } });
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    if (token !== this.runToken || this.videoAbort) return;

    const clipFps = done > 1 ? Math.min(60, Math.max(1, Math.round(((done - 1) * 1000) / durationMs))) : 30;
    const clip = this.recorder.exportClip(this.rehab, clipFps, note, 'video');
    this.emitSnapshot({ status: 'ready', tracking: true, videoAnalysis: { done, total } }, true);
    if (clip.frames.length >= 15) {
      this.events.emit('videoEnded', clip);
    }
  }

  startSimulation(opts: { calibrate?: boolean } = {}): void {
    this.stopPoseLoop();
    this.runToken += 1;
    this.videoAbort = true;
    this.clearVideoSource();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.poseEngine.dispose();
    this.fps.reset();
    this.source = 'simulated';
    this.sim = new SyntheticPoseSource(this.exercise, this.rehab);
    this.clip = null;
    this.calibrating = opts.calibrate ?? false;
    this.resetAssessment();
    this.running = true;
    this.emitSnapshot(
      {
        status: this.calibrating ? 'calibrating' : 'ready',
        mode: 'simulated',
        error: null,
        warnings: [],
        tracking: false,
        cue: null,
        videoAnalysis: null,
        telemetry: {
          ...this.snapshot.telemetry,
          fps: 0,
          poseFps: 0,
          droppedFrames: 0,
          latencyMs: 0,
          landmarks: 0,
          confidence: 1,
          delegate: 'synthetic',
          model: 'rig',
          mode: 'simulated',
          inference: 'synthetic',
          peopleCount: 1,
          brightness: null,
        },
      },
      true,
    );
    this.schedulePoseTick();
  }

  startClipPlayback(clip: LandmarkClip): void {
    this.stopPoseLoop();
    this.runToken += 1;
    this.videoAbort = true;
    this.clearVideoSource();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.poseEngine.dispose();
    this.fps.reset();
    this.source = 'clip';
    this.sim = null;
    this.clip = clip;
    this.clipIndex = 0;
    this.exercise = clip.exerciseId;
    this.rehab = clip.rehab;
    this.calibrating = false;
    this.resetAssessment();
    this.running = true;
    this.emitSnapshot(
      {
        status: 'ready',
        mode: 'clip',
        error: null,
        warnings: [],
        tracking: false,
        videoAnalysis: null,
        telemetry: {
          ...this.snapshot.telemetry,
          delegate: 'recorded-json',
          model: 'clip',
          mode: 'clip',
          inference: 'recorded',
        },
      },
      true,
    );
    this.schedulePoseTick();
  }

  stop(): void {
    this.stopPoseLoop();
    this.runToken += 1;
    this.videoAbort = true;
    this.clearVideoSource();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.poseEngine.dispose();
    this.sim = null;
    this.clip = null;
    this.calibrating = false;
    this.voice.cancel();
    this.resetAssessment();
    this.emitSnapshot(
      { status: 'idle', tracking: false, error: null, warnings: [], videoAnalysis: null },
      true,
    );
  }

  dispose(): void {
    this.stop();
    this.events.clear();
  }

  private ingestFrame(
    frame: PoseFrame,
    now: number,
    meta: { peopleCount: number; brightness: number | null },
  ): void {
    const out = this.analyzer.update(frame, frame.timestamp, this.rehab);
    this.lastFrame = frame;
    this.lastMetrics = out.metrics;
    this.lastActiveFaults = out.activeFaults.map((f) => f.code);

    const { framing, confidence } = assessFraming(frame);
    const warnings = assessEnvironmentWarnings({
      peopleCount: meta.peopleCount,
      brightness: meta.brightness,
      confidence,
      webglFallback: (this.source === 'camera' || this.source === 'video') && this.poseEngine.webglFallback,
    });

    if (this.calibrating) {
      const cal = this.calibration.update(frame, out.metrics, now, meta);
      this.events.emit('calibration', cal);
      if (cal.status === 'locked') {
        this.calibrating = false;
        this.analyzer.reset();
        this.analyzer.setCalibration?.(cal.baseline);
        this.recorder.clear();
        this.emitSnapshot(
          {
            status: 'ready',
            tracking: true,
            calibration: cal,
            framing,
            warnings,
          },
          true,
        );
      } else {
        this.emitSnapshot(
          {
            status: 'calibrating',
            tracking: true,
            calibration: cal,
            framing,
            warnings,
            metrics: out.metrics,
          },
          false,
        );
      }
      this.events.emit('frame', this.getRenderState());
      return;
    }

    this.recorder.push(frame, out.metrics, out.phase, this.lastActiveFaults);

    if (out.rep) {
      if (out.rep.score.total > this.bestScore) {
        this.bestScore = out.rep.score.total;
        out.rep.score.isPersonalBest = true;
      }
      const capture = this.recorder.capture(out.rep, this.source === 'clip' ? 'recorded' : 'live');
      this.events.emit('rep', capture);
    }

    const { cue, spokenText } = this.coach.update(out.activeFaults, now);
    if (spokenText) this.voice.speak(spokenText.text, spokenText.code, now);

    if (this.autoTier && this.source !== 'video') {
      const downgrade = this.fps.checkTierDowngrade(this.tier, now);
      if (downgrade) {
        this.tier = downgrade;
        this.events.emit('tier', downgrade);
      }
    }

    this.snapshot = {
      ...this.snapshot,
      tracking: true,
      phase: out.phase,
      reps: out.repCount,
      metrics: out.metrics,
      activeFaults: out.activeFaults,
      cue,
      framing,
      warnings,
      depthTarget: out.depthTarget,
      repProgress: out.repProgress,
      lastRep: out.rep ?? this.snapshot.lastRep,
      bestScore: this.bestScore,
    };

    this.snapshot.telemetry = {
      ...this.snapshot.telemetry,
      fps: this.fps.fps,
      poseFps: this.fps.fps,
      droppedFrames: this.fps.droppedFrames,
      latencyMs: this.source === 'camera' ? this.poseEngine.lastLatencyMs : 0,
      landmarks: frame.landmarks.filter((p) => p.visibility > 0.4).length,
      confidence,
      peopleCount: meta.peopleCount,
      brightness: meta.brightness,
      tier: this.tier,
    };

    this.events.emit('frame', this.getRenderState());
  }

  private ghostLandmarks(frame: PoseFrame): Landmark[] | undefined {
    if (!this.ghostCapture || !this.ghostPlan) return undefined;
    const plan = this.ghostPlan;
    const corrected = correctFrame(frame.world, this.lastMetrics, plan).landmarks;
    const wHipMid = mid(get(frame.world, 23), get(frame.world, 24));
    const iHipMid = mid(get(frame.landmarks, 23), get(frame.landmarks, 24));
    const wSpanL = dist(get(frame.world, 11), get(frame.world, 27));
    const iSpanL = Math.hypot(
      get(frame.landmarks, 11).x - get(frame.landmarks, 27).x,
      get(frame.landmarks, 11).y - get(frame.landmarks, 27).y,
    );
    const wSpanR = dist(get(frame.world, 12), get(frame.world, 28));
    const iSpanR = Math.hypot(
      get(frame.landmarks, 12).x - get(frame.landmarks, 28).x,
      get(frame.landmarks, 12).y - get(frame.landmarks, 28).y,
    );
    const wHeight = (wSpanL + wSpanR) / 2 || 0.85;
    const iHeight = (iSpanL + iSpanR) / 2 || 0.5;
    if (get(frame.landmarks, 23).visibility < 0.35 || get(frame.landmarks, 24).visibility < 0.35) {
      return undefined;
    }
    const s = iHeight / wHeight;
    return corrected.map((p, idx) => ({
      x: iHipMid.x + (p.x - wHipMid.x) * s,
      y: iHipMid.y + (p.y - wHipMid.y) * s,
      z: 0,
      visibility: frame.landmarks[idx]?.visibility ?? 1,
    }));
  }

  private poseTick(now: number): void {
    if (!this.running) return;
    this.schedulePoseTick();

    if (this.source === 'camera') {
      if (!this.poseEngine.ready || this.video.readyState < 2) return;
      const detected = this.poseEngine.detect(this.video, now);
      if (!detected.frame) {
        if (this.calibrating) {
          const cal = this.calibration.update(null, {}, now, {
            peopleCount: detected.peopleCount,
            brightness: detected.brightness,
          });
          const warnings = assessEnvironmentWarnings({
            peopleCount: detected.peopleCount,
            brightness: detected.brightness,
            confidence: 0,
            webglFallback: this.poseEngine.webglFallback,
          });
          this.emitSnapshot({ calibration: cal, warnings, tracking: false });
        }
        return;
      }
      if (this.lastDetectedAt > 0 && now - this.lastDetectedAt > 800) {
        this.smoother.reset();
      }
      this.lastDetectedAt = now;

      const rawFrame: PoseFrame = {
        ...detected.frame,
        timestamp: now,
      };
      const smoothed = this.smoother.filter(rawFrame, now / 1000);
      this.fps.tick(now, this.poseEngine.lastLatencyMs);
      this.ingestFrame(smoothed, now, {
        peopleCount: detected.peopleCount,
        brightness: detected.brightness,
      });
      this.emitSnapshot();
      return;
    }

    if (this.source === 'simulated' && this.sim) {
      if (now - this.lastSimFrame < 1000 / 30 - 4) return;
      this.lastSimFrame = now;
      const raw = this.sim.next(now);
      const smoothed = this.smoother.filter(raw, raw.timestamp / 1000);
      this.fps.tick(now, 0);
      this.ingestFrame(smoothed, now, { peopleCount: 1, brightness: null });
      this.emitSnapshot();
      return;
    }

    if (this.source === 'clip' && this.clip) {
      const interval = 1000 / (this.clip.fps || 30);
      if (now - this.lastSimFrame < interval - 4) return;
      this.lastSimFrame = now;
      const raw = this.clip.frames[this.clipIndex];
      this.clipIndex = (this.clipIndex + 1) % this.clip.frames.length;
      const frame: PoseFrame = {
        timestamp: now,
        landmarks: raw.landmarks,
        world: raw.world,
      };
      const smoothed = this.smoother.filter(frame, now / 1000);
      this.fps.tick(now, 0);
      this.ingestFrame(smoothed, now, { peopleCount: 1, brightness: null });
      this.emitSnapshot();
    }
  }
}
