import {
  clamp,
  get,
  type ChronoExposure,
  type FaultCode,
  type JointKey,
  type Landmark,
  type Metrics,
  type MotionTier,
} from '../../sdk';
import type { Palette } from '../palette';

export type { Palette };
export type SkeletonStyle = 'clinical' | 'precision' | 'minimal';

type BoneKind = 'torso' | 'arm' | 'leg' | 'neck';

const BONES: Array<[number, number, BoneKind]> = [
  [23, 25, 'leg'],
  [25, 27, 'leg'],
  [27, 31, 'leg'],
  [24, 26, 'leg'],
  [26, 28, 'leg'],
  [28, 32, 'leg'],
  [11, 23, 'torso'],
  [12, 24, 'torso'],
  [11, 12, 'torso'],
  [23, 24, 'torso'],
  [11, 13, 'arm'],
  [13, 15, 'arm'],
  [12, 14, 'arm'],
  [14, 16, 'arm'],
  [11, 7, 'neck'],
  [12, 8, 'neck'],
  [7, 8, 'neck'],
];

const STYLE_ALPHA: Record<SkeletonStyle, number> = {
  clinical: 0.92,
  precision: 0.78,
  minimal: 0.56,
};

const JOINT_INDEX: Record<JointKey, number> = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
};

const JOINT_ARCS: Partial<Record<JointKey, [number, number, number]>> = {
  leftKnee: [23, 25, 27],
  rightKnee: [24, 26, 28],
  leftHip: [11, 23, 25],
  rightHip: [12, 24, 26],
  leftShoulder: [23, 11, 13],
  rightShoulder: [24, 12, 14],
  leftElbow: [11, 13, 15],
  rightElbow: [12, 14, 16],
};

const NODES = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface RenderOptions {
  mirror: boolean;
  style: SkeletonStyle;
  palette: Palette;
  metrics: Metrics;
  focus: JointKey[];
  faults: FaultCode[];
  /** Joints involved in the active fault(s); only these are highlighted. */
  faultJoints?: JointKey[];
  videoWidth: number;
  videoHeight: number;
  fit?: 'cover' | 'contain';
  onVideo?: boolean;
  calibrating?: boolean;
  showAngles: boolean;
  ghost?: Landmark[];
  chrono?: ChronoExposure[];
  tier?: MotionTier;
}

interface Mapper {
  x: (nx: number) => number;
  y: (ny: number) => number;
  scale: number;
}

function makeMapper(
  width: number,
  height: number,
  videoWidth: number,
  videoHeight: number,
  mirror: boolean,
  fit: 'cover' | 'contain' = 'cover',
): Mapper {
  const vw = videoWidth || 1280;
  const vh = videoHeight || 720;
  const scaleFactor = fit === 'contain' ? Math.min(width / vw, height / vh) : Math.max(width / vw, height / vh);
  const dw = vw * scaleFactor;
  const dh = vh * scaleFactor;
  const ox = (width - dw) / 2;
  const oy = (height - dh) / 2;
  return {
    x: (nx: number) => ox + (mirror ? 1 - nx : nx) * dw,
    y: (ny: number) => oy + ny * dh,
    scale: dh / 900,
  };
}

export class SkeletonRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is unavailable');
    this.ctx = ctx;
    this.resize();
  }

  resize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.width = w;
      this.height = h;
      this.dpr = dpr;
    }
    return { width: w, height: h };
  }

  clear(): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  private alpha(visibility: number): number {
    return clamp((visibility - 0.32) / 0.28, 0, 1);
  }

  /** Draws faint stroboscopic chronophotography exposures (zero glow). */
  private drawChronoTrail(exposures: ChronoExposure[], map: Mapper, palette: Palette, tier: MotionTier): void {
    if (tier === 'minimal' || exposures.length < 2) return;
    const limit = tier === 'cinematic' ? exposures.length - 1 : Math.min(3, exposures.length - 1);
    const start = Math.max(0, exposures.length - 1 - limit);
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'butt';
    for (let idx = start; idx < exposures.length - 1; idx++) {
      const exp = exposures[idx];
      const age = (idx - start + 1) / (limit + 1);
      const color = exp.faults.length ? palette.fault : palette.primary;
      ctx.strokeStyle = rgba(color, 0.05 + age * 0.14);
      ctx.lineWidth = 1;
      for (const [a, b] of BONES) {
        const pa = get(exp.landmarks, a);
        const pb = get(exp.landmarks, b);
        if (pa.visibility < 0.45 || pb.visibility < 0.45) continue;
        ctx.beginPath();
        ctx.moveTo(map.x(pa.x), map.y(pa.y));
        ctx.lineTo(map.x(pb.x), map.y(pb.y));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Protractor-like angle arc with degree ticks and crisp tabular readout. */
  private drawAngleProtractor(
    joint: JointKey,
    lms: Landmark[],
    map: Mapper,
    metrics: Metrics,
    palette: Palette,
    isFaulty: boolean,
  ): void {
    const value = metrics[joint];
    const triplet = JOINT_ARCS[joint];
    if (!Number.isFinite(value) || !triplet) return;
    const [ia, ib, ic] = triplet;
    const la = get(lms, ia);
    const lb = get(lms, ib);
    const lc = get(lms, ic);
    if (this.alpha(lb.visibility) < 0.45) return;

    const bx = map.x(lb.x);
    const by = map.y(lb.y);
    const ax = map.x(la.x);
    const ay = map.y(la.y);
    const cx = map.x(lc.x);
    const cy = map.y(lc.y);

    const a1 = Math.atan2(ay - by, ax - bx);
    const a2 = Math.atan2(cy - by, cx - bx);
    let screenDiff = a2 - a1;
    while (screenDiff > Math.PI) screenDiff -= Math.PI * 2;
    while (screenDiff < -Math.PI) screenDiff += Math.PI * 2;

    // The label reports the true 3D joint angle, which can differ from the 2D
    // projected angle when the limb plane is foreshortened (e.g. a front-on squat).
    // Sweep the arc by the measured angle, anchored to the proximal limb, and
    // fan outward deterministically when the projected limbs are near-collinear.
    const trueSweep = clamp(value, 0, 180) * (Math.PI / 180);
    const cross = (ax - bx) * (cy - by) - (ay - by) * (cx - bx);
    const side =
      Math.abs(cross) >= 0.12
        ? screenDiff >= 0
          ? 1
          : -1
        : joint.startsWith('left')
          ? 1
          : -1;
    const diff = side * trueSweep;
    const r = Math.max(18, 22 * map.scale);
    const activeColor = palette.primary;
    const color = isFaulty ? palette.fault : activeColor;
    const casing = palette.casing;

    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = rgba(casing, 0.85);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(bx, by, r, a1, a1 + diff, diff < 0);
    ctx.stroke();

    ctx.strokeStyle = rgba(color, 0.94);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, r, a1, a1 + diff, diff < 0);
    ctx.stroke();

    // Small protractor tick marks at start, mid, and end of arc
    for (const frac of [0, 0.5, 1]) {
      const ang = a1 + diff * frac;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(ang) * (r - 3.5), by + Math.sin(ang) * (r - 3.5));
      ctx.lineTo(bx + Math.cos(ang) * (r + 3.5), by + Math.sin(ang) * (r + 3.5));
      ctx.stroke();
    }

    const label = `${Math.round(value)}°`;
    const lx = bx + Math.cos(a1 + diff * 0.5) * (r + 18);
    const ly = by + Math.sin(a1 + diff * 0.5) * (r + 14);
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = rgba(casing, 0.92);
    ctx.fillRect(lx - w / 2, ly - 9, w, 18);
    ctx.strokeStyle = rgba(color, 0.72);
    ctx.lineWidth = 1.25;
    ctx.strokeRect(lx - w / 2, ly - 9, w, 18);
    ctx.fillStyle = isFaulty ? palette.fault : palette.text;
    ctx.fillText(label, lx, ly + 0.5);
    ctx.restore();
  }

  draw(frame: { landmarks: Landmark[] } | null, opts: RenderOptions): void {
    const { width, height } = this.resize();
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!frame) return;

    const map = makeMapper(
      width,
      height,
      opts.videoWidth,
      opts.videoHeight,
      opts.mirror,
      opts.fit ?? 'cover',
    );
    const lms = frame.landmarks;
    const palette = opts.palette;
    const casing = palette.casing;
    const cleanColor = palette.primary;
    const baseAlpha = STYLE_ALPHA[opts.style];
    const focusSet = new Set<number>(opts.focus.map((j) => JOINT_INDEX[j]));
    const faulty = new Set<number>();
    for (const joint of opts.faultJoints ?? []) {
      const idx = JOINT_INDEX[joint];
      if (idx !== undefined) faulty.add(idx);
    }

    if (opts.chrono?.length) {
      this.drawChronoTrail(opts.chrono, map, palette, opts.tier ?? 'balanced');
    }

    if (opts.ghost) {
      const ghost = opts.ghost;
      ctx.save();
      ctx.strokeStyle = rgba(palette.secondary, 0.65);
      ctx.lineWidth = opts.onVideo ? 2 : 1.5;
      ctx.setLineDash([5, 5]);
      for (const [a, b] of BONES) {
        const pa = get(ghost, a);
        const pb = get(ghost, b);
        if (pa.visibility < 0.45 || pb.visibility < 0.45) continue;
        ctx.beginPath();
        ctx.moveTo(map.x(pa.x), map.y(pa.y));
        ctx.lineTo(map.x(pb.x), map.y(pb.y));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // High-contrast camera tracker: dark ink under-stroke + colored focus limbs
    ctx.save();
    ctx.lineCap = 'round';
    for (const [a, b] of BONES) {
      const pa = get(lms, a);
      const pb = get(lms, b);
      const alpha = Math.min(this.alpha(pa.visibility), this.alpha(pb.visibility));
      if (alpha <= 0.02) continue;
      const bad = faulty.has(a) || faulty.has(b);
      const tracked = focusSet.has(a) || focusSet.has(b);
      const color = bad ? palette.fault : tracked ? cleanColor : palette.primary;
      const strokeW = bad ? (opts.onVideo ? 3.2 : 2.2) : tracked ? (opts.onVideo ? 3 : 2) : (opts.onVideo ? 2.2 : 1.6);

      // Ink contrast casing so tracker stays clearly visible over any camera wall/clothing
      ctx.setLineDash(bad ? [6, 4] : []);
      ctx.strokeStyle = rgba(casing, (opts.onVideo ? 0.9 : 0.72) * alpha);
      ctx.lineWidth = strokeW + (opts.onVideo ? 3 : 2);
      ctx.beginPath();
      ctx.moveTo(map.x(pa.x), map.y(pa.y));
      ctx.lineTo(map.x(pb.x), map.y(pb.y));
      ctx.stroke();

      ctx.strokeStyle = rgba(color, (bad || tracked ? 0.98 : baseAlpha) * alpha);
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(map.x(pa.x), map.y(pa.y));
      ctx.lineTo(map.x(pb.x), map.y(pb.y));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // High-contrast joint reticles: dark ink disc + colored ring + (+)/(×) mark
    ctx.save();
    for (const index of NODES) {
      const lm = get(lms, index);
      const alpha = this.alpha(lm.visibility);
      if (alpha <= 0.02) continue;
      const bad = faulty.has(index);
      const tracked = focusSet.has(index);
      const color = bad ? palette.fault : tracked ? cleanColor : palette.primary;
      const px = map.x(lm.x);
      const py = map.y(lm.y);
      const radius = tracked || bad ? (opts.onVideo ? 6 : 5) : (opts.onVideo ? 4.5 : 3.5);
      const arm = index === 0 ? 6.5 : tracked || bad ? 5.5 : 4.2;

      ctx.fillStyle = rgba(casing, 0.88 * alpha);
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(color, 0.98 * alpha);
      ctx.lineWidth = opts.onVideo ? 2 : 1.5;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      if (bad) {
        ctx.moveTo(px - arm, py - arm);
        ctx.lineTo(px + arm, py + arm);
        ctx.moveTo(px + arm, py - arm);
        ctx.lineTo(px - arm, py + arm);
      } else {
        ctx.moveTo(px - arm, py);
        ctx.lineTo(px + arm, py);
        ctx.moveTo(px, py - arm);
        ctx.lineTo(px, py + arm);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (opts.showAngles) {
      for (const joint of opts.focus) {
        const idx = JOINT_INDEX[joint];
        this.drawAngleProtractor(joint, lms, map, opts.metrics, palette, faulty.has(idx));
      }
    }
  }
}
