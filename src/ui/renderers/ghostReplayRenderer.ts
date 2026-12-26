import {
  clamp,
  get,
  lerp,
  projectWorld,
  type CameraTransform,
  type CorrectionPlan,
  type Landmark,
  type RecordedFrame,
  type V3,
} from '../../sdk';
import type { Palette } from '../palette';

export type ReplayMode = 'focus' | 'full';

const BONES: Array<[number, number]> = [
  [23, 25],
  [25, 27],
  [27, 29],
  [29, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [30, 32],
  [11, 23],
  [12, 24],
  [11, 12],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 7],
  [12, 8],
];

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function centroidWorld(lms: Landmark[], indices: number[]): V3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const i of indices) {
    x += lms[i].x;
    y += lms[i].y;
    z += lms[i].z;
  }
  return { x: x / indices.length, y: y / indices.length, z: z / indices.length };
}

export function computeReplayCamera(
  frames: RecordedFrame[],
  width: number,
  height: number,
): CameraTransform {
  if (!frames.length) {
    return { scale: height * 0.5, cx: 0, cy: height * 0.2, yaw: 0.38, pitch: 0.05, origin: { x: 0, y: 0, z: 0 } };
  }
  let minY = Infinity;
  let maxY = -Infinity;
  let ax = 0;
  let az = 0;
  let samples = 0;
  for (const frame of frames) {
    for (const i of [0, 11, 12, 23, 24, 27, 28]) {
      const p = frame.world[i];
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const ankleMid = centroidWorld(frame.world, [27, 28]);
    ax += ankleMid.x;
    az += ankleMid.z;
    samples += 1;
  }
  const bodyHeight = Math.max(0.6, maxY - minY);
  const origin = { x: ax / samples, y: maxY, z: az / samples };
  return {
    scale: (height * 0.68) / bodyHeight,
    cx: 0,
    cy: height * 0.4,
    yaw: 0.4,
    pitch: 0.04,
    origin,
  };
}

export interface GhostDrawOptions {
  camera: CameraTransform;
  recorded: Landmark[];
  corrected: Landmark[];
  plan: CorrectionPlan;
  mode: ReplayMode;
  playheadSec: number;
  peakSec: number;
  accent: string;
  faultColor: string;
  secondary: string;
  label: string;
  showArc: boolean;
}

interface Pt {
  x: number;
  y: number;
}

export class GhostReplayRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private palette: Palette;
  private width = 0;
  private height = 0;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement, palette: Palette) {
    this.canvas = canvas;
    this.palette = palette;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is unavailable');
    this.ctx = ctx;
  }

  resize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w !== this.width || h !== this.height) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.width = w;
      this.height = h;
      this.dpr = dpr;
    }
    return { width: w, height: h };
  }

  private project(p: V3, cam: CameraTransform): Pt {
    const q = projectWorld(p, cam, this.width, this.height);
    return { x: q.x, y: q.y };
  }

  private drawFloor(cam: CameraTransform, boneColor: string): void {
    const ctx = this.ctx;
    const y = 0;
    ctx.save();
    ctx.strokeStyle = rgba(boneColor, 0.08);
    ctx.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      const p1 = this.project({ x: i * 0.35, y, z: -1.6 }, cam);
      const p2 = this.project({ x: i * 0.35, y, z: 1.6 }, cam);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    for (let j = -5; j <= 5; j++) {
      const p1 = this.project({ x: -2.2, y, z: j * 0.32 }, cam);
      const p2 = this.project({ x: 2.2, y, z: j * 0.32 }, cam);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private skeleton(
    lms: Landmark[],
    cam: CameraTransform,
    color: string,
    alpha: number,
    width: number,
    dashed: boolean,
    joints: number[] = [],
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [5, 4] : []);
    for (const [a, b] of BONES) {
      const pa = this.project(get(lms, a), cam);
      const pb = this.project(get(lms, b), cam);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const i of joints) {
      const p = this.project(get(lms, i), cam);
      const arm = 4;
      ctx.strokeStyle = rgba(color, Math.min(1, alpha + 0.35));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (dashed) {
        ctx.moveTo(p.x - arm, p.y - arm);
        ctx.lineTo(p.x + arm, p.y + arm);
        ctx.moveTo(p.x + arm, p.y - arm);
        ctx.lineTo(p.x - arm, p.y + arm);
      } else {
        ctx.moveTo(p.x - arm, p.y);
        ctx.lineTo(p.x + arm, p.y);
        ctx.moveTo(p.x, p.y - arm);
        ctx.lineTo(p.x, p.y + arm);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  faultJoints(plan: CorrectionPlan): number[] {
    const f = plan.faults;
    const joints: number[] = [];
    if (f.includes('SHALLOW_DEPTH') || f.includes('KNEE_VALGUS') || f.includes('KNEE_OVER_TOES')) {
      joints.push(23, 25, 27, 24, 26, 28);
    }
    if (f.includes('TORSO_COLLAPSE')) joints.push(11, 12, 23, 24);
    if (f.includes('SHOULDER_SHRUG') || f.includes('ASYMMETRIC_RAISE')) joints.push(11, 12, 13, 14);
    if (f.includes('EXCESSIVE_ELBOW_BEND')) joints.push(13, 15, 14, 16);
    if (f.includes('INCOMPLETE_EXTENSION')) joints.push(25, 27, 26, 28);
    return [...new Set(joints)];
  }

  private chainBones(plan: CorrectionPlan): Array<[number, number]> {
    const f = plan.faults;
    const set = new Set<string>();
    const out: Array<[number, number]> = [];
    const addBone = (a: number, b: number) => {
      const key = `${a}-${b}`;
      if (set.has(key)) return;
      set.add(key);
      out.push([a, b]);
    };
    if (f.includes('SHALLOW_DEPTH') || f.includes('KNEE_VALGUS') || f.includes('KNEE_OVER_TOES')) {
      addBone(23, 25);
      addBone(25, 27);
      addBone(24, 26);
      addBone(26, 28);
    }
    if (f.includes('TORSO_COLLAPSE')) {
      addBone(23, 11);
      addBone(24, 12);
      addBone(11, 12);
    }
    if (f.includes('SHOULDER_SHRUG') || f.includes('ASYMMETRIC_RAISE')) {
      addBone(11, 13);
      addBone(12, 14);
      addBone(11, 12);
    }
    if (f.includes('EXCESSIVE_ELBOW_BEND')) {
      addBone(13, 15);
      addBone(14, 16);
    }
    if (f.includes('INCOMPLETE_EXTENSION')) {
      addBone(25, 27);
      addBone(26, 28);
    }
    return out;
  }

  draw(opts: GhostDrawOptions): void {
    this.resize();
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const { camera, recorded, corrected, plan, mode, accent, faultColor, secondary } = opts;
    this.drawFloor(camera, accent);

    const faultJoints = this.faultJoints(plan);
    const scale = clamp(camera.scale / 420, 0.8, 1.4);

    if (mode === 'full') {
      // Corrected target in solid bone, recorded faulted trajectory in dashed signal
      this.skeleton(corrected, camera, accent, 0.72, 1.8 * scale, false, faultJoints);
      this.skeleton(recorded, camera, faultColor, 0.88, 1.8 * scale, true, faultJoints);
    } else {
      this.skeleton(recorded, camera, secondary, 0.3, 1.2 * scale, false, []);
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = rgba(faultColor, 0.92);
      ctx.lineWidth = 2.0 * scale;
      ctx.setLineDash([6, 4]);
      for (const [a, b] of this.chainBones(plan)) {
        const pa = this.project(get(recorded, a), camera);
        const pb = this.project(get(recorded, b), camera);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(accent, 0.94);
      ctx.lineWidth = 1.8 * scale;
      for (const [a, b] of this.chainBones(plan)) {
        const pa = this.project(get(corrected, a), camera);
        const pb = this.project(get(corrected, b), camera);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();

      for (const i of faultJoints) {
        const p = this.project(get(recorded, i), camera);
        const q = this.project(get(corrected, i), camera);
        ctx.save();
        ctx.strokeStyle = rgba(faultColor, 0.95);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x - 4, p.y - 4);
        ctx.lineTo(p.x + 4, p.y + 4);
        ctx.moveTo(p.x + 4, p.y - 4);
        ctx.lineTo(p.x - 4, p.y + 4);
        ctx.stroke();

        ctx.strokeStyle = rgba(accent, 0.95);
        ctx.beginPath();
        ctx.moveTo(q.x - 4, q.y);
        ctx.lineTo(q.x + 4, q.y);
        ctx.moveTo(q.x, q.y - 4);
        ctx.lineTo(q.x, q.y + 4);
        ctx.stroke();
        ctx.restore();
      }

      if (opts.showArc) {
        const joint = plan.faults.includes('TORSO_COLLAPSE')
          ? 11
          : plan.faults.includes('EXCESSIVE_ELBOW_BEND')
            ? 13
            : 25;
        const from = this.project(get(recorded, joint), camera);
        const to = this.project(get(corrected, joint), camera);
        const mx = (from.x + to.x) / 2 + 24;
        const my = (from.y + to.y) / 2 - 36;
        ctx.save();
        ctx.strokeStyle = rgba(accent, 0.72);
        ctx.lineWidth = 1.25;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(mx, my, to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (opts.label) {
          ctx.font = '500 12px "JetBrains Mono", monospace';
          const w = ctx.measureText(opts.label).width + 16;
          ctx.fillStyle = this.palette.casing;
          ctx.fillRect(to.x + 12, to.y - 30, w, 22);
          ctx.strokeStyle = rgba(accent, 0.35);
          ctx.strokeRect(to.x + 12, to.y - 30, w, 22);
          ctx.fillStyle = accent;
          ctx.textBaseline = 'middle';
          ctx.fillText(opts.label, to.x + 20, to.y - 19);
        }
      }
    }
  }

  drawTimecode(text: string, sub: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = rgba(this.palette.text, 0.6);
    ctx.fillText(text, 20, this.height - 28);
    ctx.fillStyle = rgba(this.palette.secondary, 0.9);
    ctx.fillText(sub, 20, this.height - 12);
    ctx.restore();
  }
}

export const replayLerp = lerp;
export const replayClamp = clamp;
