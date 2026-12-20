import type { FilesetResolver as FilesetResolverType, PoseLandmarker as PoseLandmarkerType } from '@mediapipe/tasks-vision';
import type { EngineError, Landmark, PoseFrame } from '../sdk/types';

export type ModelQuality = 'full' | 'lite';

export interface DetectionResult {
  frame: PoseFrame | null;
  peopleCount: number;
  brightness: number | null;
  dropped?: boolean;
}

function toLandmark(p: { x: number; y: number; z: number; visibility?: number }): Landmark {
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    visibility: p.visibility ?? 1,
  };
}

/**
 * Samples average frame luminance via OffscreenCanvas (zero DOM dependency).
 * Returns 0..1 brightness or null if OffscreenCanvas is unavailable.
 */
function sampleVideoLuma(
  video: HTMLVideoElement,
  scratch: { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } | null,
): number | null {
  if (!scratch || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  const w = 32;
  const h = 18;
  scratch.ctx.drawImage(video, 0, 0, w, h);
  const data = scratch.ctx.getImageData(0, 0, w, h).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return sum / ((data.length / 4) * 255);
}

/**
 * Thin, lazy-loaded wrapper around MediaPipe PoseLandmarker in VIDEO mode.
 * Zero DOM dependency aside from the HTMLVideoElement handed to detect().
 */
export class PoseEngine {
  private landmarker: PoseLandmarkerType | null = null;
  private lastVideoTime = -1;
  private initPromise: Promise<void> | null = null;
  private inferring = false;
  private lastLumaAt = 0;
  private lastBrightness: number | null = null;
  private lumaCanvas: { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } | null = null;

  quality: ModelQuality = 'full';
  delegate: 'GPU' | 'CPU' = 'GPU';
  webglFallback = false;
  ready = false;
  lastLatencyMs = 0;
  lastError: EngineError | null = null;

  constructor() {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(32, 18);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) this.lumaCanvas = { canvas, ctx };
    }
  }

  async init(quality: ModelQuality = 'full'): Promise<void> {
    if (this.ready && this.quality === quality) return;
    if (this.initPromise) return this.initPromise;

    this.lastError = null;
    this.initPromise = (async () => {
      try {
        const visionMod = await import('@mediapipe/tasks-vision');
        const FilesetResolver = visionMod.FilesetResolver as typeof FilesetResolverType;
        const PoseLandmarker = visionMod.PoseLandmarker as typeof PoseLandmarkerType;

        const vision = await FilesetResolver.forVisionTasks('/wasm');
        const modelAssetPath =
          quality === 'lite'
            ? '/models/pose_landmarker_lite.task'
            : '/models/pose_landmarker_full.task';

        const create = (delegate: 'GPU' | 'CPU') =>
          PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            numPoses: 2,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });

        let landmarker: PoseLandmarkerType;
        let delegate: 'GPU' | 'CPU' = 'GPU';
        let webglFallback = false;
        try {
          landmarker = await create('GPU');
        } catch {
          landmarker = await create('CPU');
          delegate = 'CPU';
          webglFallback = true;
        }

        this.landmarker?.close();
        this.landmarker = landmarker;
        this.delegate = delegate;
        this.webglFallback = webglFallback;
        this.quality = quality;
        this.lastVideoTime = -1;
        this.ready = true;
      } catch (err) {
        this.ready = false;
        this.lastError = {
          code: 'MODEL_LOAD_FAILED',
          title: 'Pose model failed to load',
          message:
            err instanceof Error
              ? `Could not initialize on-device pose tracking (${err.message}).`
              : 'Could not initialize on-device pose tracking.',
          recoverable: true,
          action: 'Retry model load',
        };
        throw err;
      }
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): DetectionResult {
    if (!this.landmarker || video.readyState < 2) {
      return { frame: null, peopleCount: 0, brightness: this.lastBrightness };
    }
    if (this.inferring) {
      return { frame: null, peopleCount: 0, brightness: this.lastBrightness, dropped: true };
    }
    if (video.currentTime === this.lastVideoTime) {
      return { frame: null, peopleCount: 0, brightness: this.lastBrightness };
    }
    this.lastVideoTime = video.currentTime;

    if (timestampMs - this.lastLumaAt > 600) {
      this.lastLumaAt = timestampMs;
      this.lastBrightness = sampleVideoLuma(video, this.lumaCanvas);
    }

    this.inferring = true;
    try {
      const started = performance.now();
      const result = this.landmarker.detectForVideo(video, timestampMs);
      this.lastLatencyMs = performance.now() - started;

      const peopleCount = result.landmarks?.length ?? 0;
      const image = result.landmarks?.[0];
      const world = result.worldLandmarks?.[0];
      if (!image || image.length < 33) {
        return { frame: null, peopleCount, brightness: this.lastBrightness };
      }

      return {
        frame: {
          timestamp: timestampMs,
          landmarks: image.map(toLandmark),
          world: (world && world.length >= 33 ? world : image).map(toLandmark),
        },
        peopleCount,
        brightness: this.lastBrightness,
      };
    } finally {
      this.inferring = false;
    }
  }

  dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.ready = false;
    this.inferring = false;
  }
}
