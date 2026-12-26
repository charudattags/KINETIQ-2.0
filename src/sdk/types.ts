export interface V3 {
  x: number;
  y: number;
  z: number;
}

export interface Landmark extends V3 {
  visibility: number;
}

/** MediaPipe BlazePose landmark indices (33-point topology). */
export const LM = {
  nose: 0,
  leftEyeInner: 1,
  leftEye: 2,
  leftEyeOuter: 3,
  rightEyeInner: 4,
  rightEye: 5,
  rightEyeOuter: 6,
  leftEar: 7,
  rightEar: 8,
  leftMouth: 9,
  rightMouth: 10,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftThumb: 21,
  rightThumb: 22,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFootIndex: 31,
  rightFootIndex: 32,
} as const;

export type ExerciseId = 'squat' | 'armRaise' | 'kneeExtension' | 'lunge';

export type Phase = 'idle' | 'descending' | 'bottom' | 'ascending' | 'complete';

export type Side = 'left' | 'right';

export type JointKey =
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftWrist'
  | 'rightWrist'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftAnkle'
  | 'rightAnkle';

export type FaultCode =
  | 'SHALLOW_DEPTH'
  | 'TORSO_COLLAPSE'
  | 'KNEE_VALGUS'
  | 'ASYMMETRIC_SHIFT'
  | 'SHOULDER_SHRUG'
  | 'EXCESSIVE_ELBOW_BEND'
  | 'ASYMMETRIC_RAISE'
  | 'INCOMPLETE_ROM'
  | 'INCOMPLETE_EXTENSION'
  | 'TOO_FAST_ECCENTRIC'
  | 'HIP_COMPENSATION'
  | 'KNEE_OVER_TOES'
  | 'KNEE_ASYMMETRY';

export type Severity = 'low' | 'medium' | 'high';

export interface FaultSpec {
  code: FaultCode;
  severity: Severity;
  /** Short mid-rep verbal cue, 4-7 words. */
  cue: string;
  /** Longer coaching sentence for cards and narration. */
  message: string;
  /** Measured value in the metric's own unit (deg, ratio, ...). */
  measured: number;
  /** Clinical target for that metric. */
  target: number;
  unit: 'deg' | 'ratio' | 'cm' | 'ms';
  joints: JointKey[];
}

export interface ActiveFault extends FaultSpec {
  sinceMs: number;
  peak: number;
  peakAtMs: number;
}

export interface PoseFrame {
  /** Monotonic timestamp in ms (e.g. performance.now() or recorded clip offset). */
  timestamp: number;
  /** 33 normalized image landmarks (unmirrored source coordinates). */
  landmarks: Landmark[];
  /** 33 metric world landmarks (y down, origin near pelvis). */
  world: Landmark[];
}

export interface DerivedPose {
  headCenter: Landmark;
  neck: Landmark;
  pelvis: Landmark;
  shoulderMid: Landmark;
  hipMid: Landmark;
  shoulderWidth: number;
  hipWidth: number;
  bodyHeight: number;
}

export interface MetricExtremes {
  first: number;
  last: number;
  min: number;
  max: number;
}

export type Metrics = Record<string, number>;

export interface RepScore {
  total: number;
  romScore: number;
  controlScore: number;
  symmetryScore: number;
  grade: 'clean' | 'minor' | 'fault';
  isPersonalBest?: boolean;
}

export interface RepResult {
  index: number;
  exerciseId: ExerciseId;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  eccentricMs?: number;
  faults: FaultSpec[];
  good: boolean;
  romDeg: number;
  depthDeg: number;
  rehab: boolean;
  peaks: Record<string, MetricExtremes>;
  score: RepScore;
  keyframes?: RecordedFrame[];
}

export interface RecordedFrame {
  t: number;
  landmarks: Landmark[];
  world: Landmark[];
  angles: Metrics;
  phase: Phase;
  faults: FaultCode[];
}

export interface CapturedRep {
  id: string;
  exerciseId: ExerciseId;
  result: RepResult;
  frames: RecordedFrame[];
  /** Evenly sampled keyframes + fault peak frame for motion-study plates. */
  strip?: RecordedFrame[];
  source: 'live' | 'recorded';
  label?: string;
}

export interface ChronoExposure {
  t: number;
  landmarks: Landmark[];
  faults: FaultCode[];
}

export interface LandmarkClip {
  version: 1;
  exerciseId: ExerciseId;
  rehab: boolean;
  fps: number;
  recordedAt: string;
  source?: SourceMode;
  frames: PoseFrame[];
  note?: string;
}

export interface AnalyzerOutput {
  phase: Phase;
  repCount: number;
  rep?: RepResult;
  activeFaults: ActiveFault[];
  metrics: Metrics;
  /** 0..1 progress through the current repetition (or the last one). */
  repProgress: number;
  repStartedAt: number | null;
  depthTarget: number;
  signal: number | null;
}

export interface ExerciseMeta {
  id: ExerciseId;
  name: string;
  short: string;
  tagline: string;
  description: string;
  joints: JointKey[];
  targetReps: number;
  cueLabel: string;
}

export interface ExerciseAnalyzer {
  meta: ExerciseMeta;
  reset(): void;
  setCalibration?(baseline: Metrics): void;
  update(frame: PoseFrame, tMs: number, rehab: boolean): AnalyzerOutput;
  focusJoints(): JointKey[];
}

export type ErrorCode =
  | 'CAMERA_DENIED'
  | 'NO_CAMERA'
  | 'CAMERA_BUSY'
  | 'CAMERA_UNSUPPORTED'
  | 'LOW_LIGHT'
  | 'MULTIPLE_PEOPLE'
  | 'MODEL_LOAD_FAILED'
  | 'WEBGL_UNAVAILABLE'
  | 'STORAGE_FAILED';

export interface EngineError {
  code: ErrorCode;
  title: string;
  message: string;
  recoverable: boolean;
  action: string;
}

export type MotionTier = 'cinematic' | 'balanced' | 'minimal';

export type CalibrationStatus = 'uncalibrated' | 'checking' | 'locked';

export interface CalibrationState {
  status: CalibrationStatus;
  progress: number;
  bodyVisible: boolean;
  lightingOk: boolean;
  singlePerson: boolean;
  baseline: Record<string, number>;
  message: string;
}

export type SourceMode = 'camera' | 'simulated' | 'clip' | 'video';
export type FramingState = 'ok' | 'step-back' | 'no-pose';
export type SessionStatus = 'idle' | 'starting' | 'calibrating' | 'ready' | 'analyzing' | 'error';

export interface VideoAnalysisState {
  done: number;
  total: number;
}

export interface LiveTelemetry {
  fps: number;
  poseFps: number;
  droppedFrames: number;
  latencyMs: number;
  landmarks: number;
  confidence: number;
  delegate: string;
  model: string;
  mode: SourceMode;
  inference: 'wasm-gpu' | 'wasm-cpu' | 'synthetic' | 'recorded';
  peopleCount: number;
  brightness: number | null;
  tier: MotionTier;
}

export interface LiveCue {
  id: number;
  code: FaultCode;
  cue: string;
  message: string;
  severity: FaultSpec['severity'];
}

export interface LiveSnapshot {
  status: SessionStatus;
  error: EngineError | null;
  warnings: EngineError[];
  mode: SourceMode;
  tracking: boolean;
  phase: Phase;
  reps: number;
  metrics: Metrics;
  activeFaults: ActiveFault[];
  cue: LiveCue | null;
  telemetry: LiveTelemetry;
  framing: FramingState;
  calibration: CalibrationState;
  depthTarget: number;
  repProgress: number;
  videoAnalysis: VideoAnalysisState | null;
  lastRep: RepResult | null;
  bestScore: number;
}
