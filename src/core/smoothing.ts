import type { Landmark, PoseFrame } from '../sdk/types';

class LowPass {
  private y = 0;
  private ready = false;

  filter(x: number, alpha: number): number {
    if (!this.ready) {
      this.y = x;
      this.ready = true;
      return x;
    }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }

  reset(): void {
    this.ready = false;
    this.y = 0;
  }
}

/**
 * One-Euro filter: steady when still, near-zero lag when moving fast.
 * Reference: Casiez, Roussel & Vogel (2012).
 */
export class OneEuroFilter {
  private xf = new LowPass();
  private dxf = new LowPass();
  private lastX: number | null = null;
  private lastT: number | null = null;

  constructor(
    private minCutoff = 1.2,
    private beta = 0.015,
    private dCutoff = 1.0,
  ) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, tSeconds: number): number {
    let dt = 1 / 30;
    if (this.lastT !== null && tSeconds > this.lastT) {
      dt = Math.min(tSeconds - this.lastT, 0.25);
    }
    this.lastT = tSeconds;

    let dx = 0;
    if (this.lastX !== null) dx = (x - this.lastX) / dt;
    this.lastX = x;

    const edx = this.dxf.filter(dx, OneEuroFilter.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xf.filter(x, OneEuroFilter.alpha(cutoff, dt));
  }

  reset(): void {
    this.xf.reset();
    this.dxf.reset();
    this.lastX = null;
    this.lastT = null;
  }
}

const AXES = 4; // x, y, z, visibility

/** Applies a One-Euro filter per landmark and per axis, for image + world sets. */
export class PoseSmoother {
  private image: OneEuroFilter[];
  private world: OneEuroFilter[];

  constructor(minCutoff = 1.2, beta = 0.015) {
    this.image = Array.from({ length: 33 * AXES }, () => new OneEuroFilter(minCutoff, beta));
    this.world = Array.from({ length: 33 * AXES }, () => new OneEuroFilter(minCutoff, beta));
  }

  private applySet(set: Landmark[], filters: OneEuroFilter[], t: number): Landmark[] {
    const out: Landmark[] = new Array(set.length);
    for (let i = 0; i < set.length; i++) {
      const p = set[i];
      if (!p) {
        out[i] = { x: 0, y: 0, z: 0, visibility: 0 };
        continue;
      }
      const base = i * AXES;
      out[i] = {
        x: filters[base].filter(p.x, t),
        y: filters[base + 1].filter(p.y, t),
        z: filters[base + 2].filter(p.z, t),
        visibility: Math.max(0, Math.min(1, filters[base + 3].filter(p.visibility, t))),
      };
    }
    return out;
  }

  filter(frame: PoseFrame, tSeconds: number): PoseFrame {
    return {
      timestamp: frame.timestamp,
      landmarks: this.applySet(frame.landmarks, this.image, tSeconds),
      world: this.applySet(frame.world, this.world, tSeconds),
    };
  }

  reset(): void {
    for (const f of this.image) f.reset();
    for (const f of this.world) f.reset();
  }
}
