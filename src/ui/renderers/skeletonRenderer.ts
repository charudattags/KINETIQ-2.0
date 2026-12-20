import { clamp, get, type ChronoExposure, type FaultCode, type JointKey, type Landmark, type Metrics, type MotionTier } from '../../sdk';

export type SkeletonStyle = 'clinical' | 'precision' | 'minimal';

export interface Palette {
  primary: string;
  secondary: string;
  warn: string;
  fault: string;
  text: string;
}

export const DEFAULT_PALETTE: Palette = {
  primary: '#A6F77B',
  secondary: '#6CE5E8',
  warn: '#FFD166',
  fault: '#FF5C77',
  text: '#F2F6F5',
};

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
  videoWidth: number;
  videoHeight: number;
  showAngles: boolean;
  /** Corrected reference skeleton in image space (live mirror practice). */
  ghost?: Landmark[];
  /** Chronophotography stroboscopic trail frames (oldest -> newest). */
  chrono?: ChronoExposure[];
  /** Motion tier controls trail density (minimal disables stroboscopic trail). */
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
): Mapper {
  const vw = videoWidth || 1280;
  const vh = videoHeight || 720;
  const cover = Math.max(width / vw, height / vh);
  const dw = vw * cover;
  const dh = vh * cover;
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

  private drawChronoTrail(exposures: ChronoExposure[], map: Mapper, palette: Palette, tier: MotionTier): void {
    if (tier === 'minimal' || exposures.length < 2) return;
    const limit = tier === 'cinematic' ? exposures.length - 1 : Math.min(3, exposures.length - 1);
    const start = Math.max(0, exposures.length - 1 - limit);
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    for (let idx = start; idx < exposures.length - 1; idx++) {
      const exp = exposures[idx];
      const age = (idx - start + 1) / (limit + 1);
      const color = exp.faults.length ? palette.fault : palette.secondary;
      ctx.strokeStyle = rgba(color, 0.06 + age * 0.14);
      ctx.lineWidth = Math.max(1, 1.4 * map.scale);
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

  private drawAngleLabel(joint: JointKey, lms: Landmark[], map: Mapper, metrics: Metrics, palette: Palette): void {
    const value = metrics[joint];
    if (!Number.isFinite(value)) return;
    const index = JOINT_INDEX[joint];
    const lm = get(lms, index);
    if (this.alpha(lm.visibility) < 0.5) return;
    const x = map.x(lm.x) + 18 * map.scale;
    const y = map.y(lm.y) - 18 * map.scale;
    const label = `${Math.round(value)}°`;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(8, 12, 14, 0.72)';
    ctx.strokeStyle = rgba(palette.secondary, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 10, w, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(palette.text, 0.92);
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  draw(frame: { landmarks: Landmark[] } | null, opts: RenderOptions): void {
    const { width, height } = this.resize();
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!frame) return;

    const map = makeMapper(width, height, opts.videoWidth, opts.videoHeight, opts.mirror);
    const lms = frame.landmarks;
    const palette = opts.palette;
    const baseAlpha = STYLE_ALPHA[opts.style];
    const faulty = new Set<number>();
    for (const joint of opts.focus) {
      if (opts.faults.length) faulty.add(JOINT_INDEX[joint]);
    }

    if (opts.chrono?.length) {
      this.drawChronoTrail(opts.chrono, map, palette, opts.tier ?? 'balanced');
    }

    if (opts.ghost) {
      const ghost = opts.ghost;
      ctx.save();
      ctx.strokeStyle = rgba(palette.secondary, 0.42);
      ctx.lineWidth = Math.max(1.2, 1.8 * map.scale);
      ctx.setLineDash([5, 7]);
      for (const [a, b] of BONES) {
        const pa = get(ghost, a);
        const pb = get(ghost, b);
        if (pa.visibility < 0.5 || pb.visibility < 0.5) continue;
        ctx.beginPath();
        ctx.moveTo(map.x(pa.x), map.y(pa.y));
        ctx.lineTo(map.x(pb.x), map.y(pb.y));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.lineCap = 'round';
    for (const [a, b] of BONES) {
      const pa = get(lms, a);
      const pb = get(lms, b);
      const alpha = Math.min(this.alpha(pa.visibility), this.alpha(pb.visibility));
      if (alpha <= 0.02) continue;
      const bad = faulty.has(a) || faulty.has(b);
      const color = bad ? palette.fault : palette.primary;
      ctx.strokeStyle = rgba(color, (bad ? 0.95 : baseAlpha) * alpha);
      ctx.lineWidth = (opts.style === 'minimal' ? 1.6 : 2.4) * Math.max(0.8, map.scale);
      // Non-color encoding: dashed line on faulty segments, solid on good segments
      ctx.setLineDash(bad ? [6, 4] : []);
      ctx.shadowColor = rgba(color, 0.55);
      ctx.shadowBlur = bad ? 14 : 8;
      ctx.beginPath();
      ctx.moveTo(map.x(pa.x), map.y(pa.y));
      ctx.lineTo(map.x(pb.x), map.y(pb.y));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    for (const index of NODES) {
      const lm = get(lms, index);
      const alpha = this.alpha(lm.visibility);
      if (alpha <= 0.02) continue;
      const bad = faulty.has(index);
      const color = bad ? palette.fault : palette.secondary;
      const r = (index === 0 ? 5 : 3.6) * Math.max(0.85, map.scale);
      const px = map.x(lm.x);
      const py = map.y(lm.y);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, 0.95 * alpha);
      ctx.shadowColor = rgba(color, 0.8);
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;

      if (bad) {
        // Non-color fault glyph: small cross mark
        const arm = r * 1.9;
        ctx.strokeStyle = rgba(color, 0.9 * alpha);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px - arm, py - arm);
        ctx.lineTo(px + arm, py + arm);
        ctx.moveTo(px + arm, py - arm);
        ctx.lineTo(px - arm, py + arm);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, r * 2.1, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(color, 0.22 * alpha);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();

    if (opts.showAngles) {
      for (const joint of opts.focus) this.drawAngleLabel(joint, lms, map, opts.metrics, palette);
    }
  }
}
