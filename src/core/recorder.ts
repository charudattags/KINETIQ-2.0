import type {
  CapturedRep,
  ChronoExposure,
  ExerciseId,
  FaultCode,
  LandmarkClip,
  Metrics,
  Phase,
  PoseFrame,
  RecordedFrame,
  RepResult,
} from '../sdk/types';
import { uid } from './geometry';

const MAX_FRAMES = 900; // ~30s at 30fps
const MAX_CHRONO_EXPOSURES = 7;
const CHRONO_INTERVAL_MS = 110;

/**
 * Evenly samples keyframe exposures across a captured repetition for
 * Muybridge-style motion-study strips, ensuring start/mid/end frames are kept.
 */
export function extractRepStrip(frames: RecordedFrame[], count = 6): RecordedFrame[] {
  if (frames.length <= count) return frames;
  const out: RecordedFrame[] = [];
  const lastIdx = frames.length - 1;
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / Math.max(1, count - 1)) * lastIdx);
    out.push(frames[idx]);
  }
  return out;
}

/**
 * Rolling buffer of landmark frames plus a chronophotography exposure ring buffer.
 * Pure TypeScript with zero DOM dependency.
 */
export class MotionRecorder {
  private frames: RecordedFrame[] = [];
  private clipFrames: PoseFrame[] = [];
  private exposures: ChronoExposure[] = [];
  private lastExposureAt = -Infinity;
  private exercise: ExerciseId;

  constructor(exercise: ExerciseId) {
    this.exercise = exercise;
  }

  setExercise(exercise: ExerciseId): void {
    this.exercise = exercise;
    this.clear();
  }

  push(frame: PoseFrame, angles: Metrics, phase: Phase, faults: FaultCode[]): void {
    this.frames.push({
      t: frame.timestamp,
      landmarks: frame.landmarks,
      world: frame.world,
      angles,
      phase,
      faults,
    });
    if (this.frames.length > MAX_FRAMES) {
      this.frames.splice(0, this.frames.length - MAX_FRAMES);
    }

    this.clipFrames.push({
      timestamp: frame.timestamp,
      landmarks: frame.landmarks,
      world: frame.world,
    });
    if (this.clipFrames.length > MAX_FRAMES) {
      this.clipFrames.splice(0, this.clipFrames.length - MAX_FRAMES);
    }

    if (frame.timestamp - this.lastExposureAt >= CHRONO_INTERVAL_MS) {
      this.lastExposureAt = frame.timestamp;
      this.exposures.push({
        t: frame.timestamp,
        landmarks: frame.landmarks,
        faults,
      });
      if (this.exposures.length > MAX_CHRONO_EXPOSURES) {
        this.exposures.shift();
      }
    }
  }

  /** Returns recent stroboscopic pose exposures ordered oldest -> newest. */
  chronoTrail(): ChronoExposure[] {
    return this.exposures;
  }

  capture(result: RepResult, source: CapturedRep['source'] = 'live'): CapturedRep {
    const from = result.startedAt - 120;
    const to = result.endedAt + 120;
    const frames = this.frames.filter((f) => f.t >= from && f.t <= to);
    const strip = extractRepStrip(frames, 6);
    result.keyframes = strip;
    return {
      id: uid('rep'),
      exerciseId: this.exercise,
      result,
      frames,
      strip,
      source,
    };
  }

  exportClip(rehab: boolean, fps = 30, note?: string, source?: LandmarkClip['source']): LandmarkClip {
    const baseTime = this.clipFrames[0]?.timestamp ?? 0;
    return {
      version: 1,
      exerciseId: this.exercise,
      rehab,
      fps,
      recordedAt: new Date().toISOString(),
      source,
      note,
      frames: this.clipFrames.map((f) => ({
        timestamp: Math.round((f.timestamp - baseTime) * 100) / 100,
        landmarks: f.landmarks,
        world: f.world,
      })),
    };
  }

  get size(): number {
    return this.frames.length;
  }

  clear(): void {
    this.frames = [];
    this.clipFrames = [];
    this.exposures = [];
    this.lastExposureAt = -Infinity;
  }
}

export function parseLandmarkClip(raw: string): LandmarkClip {
  const parsed = JSON.parse(raw) as Partial<LandmarkClip>;
  if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length === 0) {
    throw new Error('Clip JSON contains no pose frames.');
  }
  const exerciseId = parsed.exerciseId ?? 'squat';
  return {
    version: 1,
    exerciseId,
    rehab: Boolean(parsed.rehab),
    fps: typeof parsed.fps === 'number' && parsed.fps > 0 ? parsed.fps : 30,
    recordedAt: typeof parsed.recordedAt === 'string' ? parsed.recordedAt : new Date().toISOString(),
    source: parsed.source === 'camera' || parsed.source === 'simulated' || parsed.source === 'clip' ? parsed.source : undefined,
    note: typeof parsed.note === 'string' ? parsed.note : undefined,
    frames: parsed.frames.map((f, idx) => {
      if (!Array.isArray(f.landmarks) || f.landmarks.length < 33) {
        throw new Error(`Frame ${idx} is missing 33 landmarks.`);
      }
      return {
        timestamp: typeof f.timestamp === 'number' ? f.timestamp : idx * 33.33,
        landmarks: f.landmarks,
        world: Array.isArray(f.world) && f.world.length >= 33 ? f.world : f.landmarks,
      };
    }),
  };
}
