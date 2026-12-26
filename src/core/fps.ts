import type { MotionTier } from '../sdk/types';

const TIER_ORDER: MotionTier[] = ['cinematic', 'balanced', 'minimal'];

/**
 * Tracks pose loop cadence, inference latency, dropped frames,
 * and sustained low-FPS conditions for automatic motion tier degradation.
 */
export class FpsTracker {
  private samples: number[] = [];
  private dropped = 0;
  private latencyMs = 0;
  private startedAt: number | null = null;
  private lowFpsSince: number | null = null;
  private lastDropAt = -Infinity;

  tick(nowMs: number, latencyMs = 0): void {
    if (this.startedAt === null) this.startedAt = nowMs;
    this.samples.push(nowMs);
    while (this.samples.length && nowMs - this.samples[0] > 1000) {
      this.samples.shift();
    }
    this.latencyMs = latencyMs;

    // Wait 1s warmup before judging FPS < 24
    if (nowMs - this.startedAt >= 1000) {
      if (this.fps < 24) {
        if (this.lowFpsSince === null) this.lowFpsSince = nowMs;
      } else {
        this.lowFpsSince = null;
      }
    }
  }

  markDropped(count = 1): void {
    this.dropped += Math.max(1, Math.floor(count));
  }

  get fps(): number {
    return this.samples.length;
  }

  get droppedFrames(): number {
    return this.dropped;
  }

  get lastLatencyMs(): number {
    return this.latencyMs;
  }

  /**
   * Returns a lower MotionTier if FPS stays below 24 for >= 2.2 seconds.
   */
  checkTierDowngrade(currentTier: MotionTier, nowMs: number): MotionTier | null {
    const idx = TIER_ORDER.indexOf(currentTier);
    if (idx < 0 || idx >= TIER_ORDER.length - 1) return null;

    if (
      this.lowFpsSince !== null &&
      nowMs - this.lowFpsSince >= 2200 &&
      nowMs - this.lastDropAt >= 4000
    ) {
      this.lastDropAt = nowMs;
      this.lowFpsSince = null;
      return TIER_ORDER[idx + 1];
    }
    return null;
  }

  reset(): void {
    this.samples = [];
    this.dropped = 0;
    this.latencyMs = 0;
    this.startedAt = null;
    this.lowFpsSince = null;
    this.lastDropAt = -Infinity;
  }
}
