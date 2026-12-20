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

const HEAD_POINT: V3 = { x: 0, y: 0, z: 0 };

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
    return { scale: height * 0.35, cx: 0, cy: height * 0.04, yaw: 0.38, pitch: 0.05, origin: { x: 0, y: 0, z: 0 } };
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
    scale: (height * 0.62) / bodyHeight,
    cx: 0,
    cy: height * 0.015,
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
  private width = 0;
  private height = 0;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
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

  private drawFloor(cam: CameraTransform): void {
    const ctx = this.ctx;
    const y = 0;
    ctx.save();
    ctx.strokeStyle = rgba('#6CE5E8', 0.06);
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
    const left = this.project({ x: -0.42, y: 0.005, z: -0.02 }, cam);
    const right = this.project({ x: 0.42, y: 0.005, z: -0.02 }, cam);
    const grad = ctx.createRadialGradient(left.x, left.y, 4, left.x, left.y, 260);
    grad.addColorStop(0, rgba('#A6F77B', 0.05));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.strokeStyle = rgba('#A6F77B', 0.12);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
    ctx.restore();
  }

  private skeleton(
    lms: Landmark[],
    cam: CameraTransform,
    color: string,
    alpha: number,
    width: number,
    glow: number,
    joints: number[] = [],
    jointColor = color,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    for (const [a, b] of BONES) {
      const pa = this.project(get(lms, a), cam);
      const pb = this.project(get(lms, b), cam);
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width;
      if (glow > 0) {
        ctx.shadowColor = rgba(color, 0.6);
        ctx.shadowBlur = glow;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const i of joints) {
      const p = this.project(get(lms, i), cam);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3.4, width * 0.62), 0, Math.PI * 2);
      ctx.fillStyle = rgba(jointColor, Math.min(1, alpha + 0.45));
      ctx.fill();
    }
    if (joints.length) {
      const head = this.project(get(lms, 0), cam);
      ctx.beginPath();
      ctx.arc(head.x, head.y, Math.max(4, width * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = rgba(jointColor, Math.min(1, alpha + 0.4));
      ctx.fill();
    }
    ctx.restore();
  }

  /** Joint indices that belong to the primary fault. */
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
    this.drawFloor(camera);

    const ankle = this.project(get(recorded, 27), camera);
    const grad = ctx.createRadialGradient(ankle.x, ankle.y, 2, ankle.x, ankle.y, 130);
    grad.addColorStop(0, 'rgba(0,0,0,0.4)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    const faultJoints = this.faultJoints(plan);
    const scale = clamp(camera.scale / 420, 0.7, 1.6);

    if (mode === 'full') {
      this.skeleton(corrected, camera, accent, 0.34, 7 * scale, 12, faultJoints, accent);
      this.skeleton(recorded, camera, faultColor, 0.5, 5.4 * scale, 8, faultJoints, faultColor);
    } else {
      this.skeleton(recorded, camera, '#94A6AE', 0.2, 6 * scale, 0, []);
      ctx.save();
      ctx.lineCap = 'round';
      for (const [a, b] of this.chainBones(plan)) {
        const pa = this.project(get(recorded, a), camera);
        const pb = this.project(get(recorded, b), camera);
        ctx.strokeStyle = rgba(faultColor, 0.85);
        ctx.lineWidth = 6.4 * scale;
        ctx.shadowColor = rgba(faultColor, 0.55);
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.lineCap = 'round';
      for (const [a, b] of this.chainBones(plan)) {
        const pa = this.project(get(corrected, a), camera);
        const pb = this.project(get(corrected, b), camera);
        ctx.strokeStyle = rgba(accent, 0.92);
        ctx.lineWidth = 3.2 * scale;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      for (const i of faultJoints) {
        const p = this.project(get(recorded, i), camera);
        const q = this.project(get(corrected, i), camera);
        const pulse = 0.6 + Math.sin(opts.playheadSec * 5 + i) * 0.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5 * scale, 0, Math.PI * 2);
        ctx.fillStyle = rgba(faultColor, 0.95);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, (7 + pulse * 6) * scale, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(faultColor, 0.28 * pulse);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(q.x, q.y, 4 * scale, 0, Math.PI * 2);
        ctx.fillStyle = rgba(accent, 0.95);
        ctx.fill();
      }

      if (opts.showArc) {
        const joint = plan.faults.includes('TORSO_COLLAPSE')
          ? 11
          : plan.faults.includes('EXCESSIVE_ELBOW_BEND')
            ? 13
            : 25;
        const from = this.project(get(recorded, joint), camera);
        const to = this.project(get(corrected, joint), camera);
        const mx = (from.x + to.x) / 2 + 26;
        const my = (from.y + to.y) / 2 - 42;
        ctx.save();
        ctx.strokeStyle = rgba(secondary, 0.85);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(mx, my, to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const angle = Math.atan2(to.y - my, to.x - mx);
        ctx.beginPath();
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - Math.cos(angle - 0.4) * 11, to.y - Math.sin(angle - 0.4) * 11);
        ctx.lineTo(to.x - Math.cos(angle + 0.4) * 11, to.y - Math.sin(angle + 0.4) * 11);
        ctx.closePath();
        ctx.fillStyle = rgba(secondary, 0.9);
        ctx.fill();
        ctx.restore();

        if (opts.label) {
          ctx.font = '600 13px "JetBrains Mono", monospace';
          const w = ctx.measureText(opts.label).width + 18;
          ctx.fillStyle = 'rgba(10,14,16,0.78)';
          ctx.beginPath();
          ctx.roundRect(to.x + 12, to.y - 34, w, 24, 8);
          ctx.fill();
          ctx.fillStyle = rgba(secondary, 0.95);
          ctx.textBaseline = 'middle';
          ctx.fillText(opts.label, to.x + 21, to.y - 21);
        }
      }
    }
  }

  drawTimecode(text: string, sub: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(242,246,245,0.42)';
    ctx.fillText(text, 24, this.height - 30);
    ctx.fillStyle = 'rgba(166,247,123,0.6)';
    ctx.fillText(sub, 24, this.height - 12);
    ctx.restore();
  }
}

export { HEAD_POINT };
export const replayLerp = lerp;
export const replayClamp = clamp;
