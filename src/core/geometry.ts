import type { DerivedPose, Landmark, PoseFrame, V3 } from '../sdk/types';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const rad2deg = (r: number): number => (r * 180) / Math.PI;
export const deg2rad = (d: number): number => (d * Math.PI) / 180;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const vec = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const mul = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const length = (a: V3): number => Math.hypot(a.x, a.y, a.z);
export const dist = (a: V3, b: V3): number => length(sub(a, b));

export const mid = (a: V3, b: V3): V3 => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  z: (a.z + b.z) / 2,
});

export const norm = (a: V3): V3 => {
  const l = length(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Angle ABC in degrees at B. */
export function angleDeg(a: V3, b: V3, c: V3): number {
  const u = sub(a, b);
  const w = sub(c, b);
  const denom = length(u) * length(w);
  if (denom < 1e-6) return 0;
  return rad2deg(Math.acos(clamp(dot(u, w) / denom, -1, 1)));
}

/** Forward/backward trunk lean from vertical-up, in degrees. */
export function leanDeg(hip: V3, shoulder: V3): number {
  const d = sub(shoulder, hip);
  return rad2deg(Math.atan2(Math.hypot(d.x, d.z), -d.y + 1e-6));
}

/** Signed lateral offset of p from the a->b line, in the x/y plane. */
export function lateralOffset(a: V3, b: V3, p: V3): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return ((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
}

export function land(p: V3, visibility = 1): Landmark {
  return { x: p.x, y: p.y, z: p.z, visibility };
}

export function get(lms: Landmark[], i: number): Landmark {
  return lms[i] ?? { x: 0, y: 0, z: 0, visibility: 0 };
}

export function visible(lms: Landmark[], i: number, min = 0.4): boolean {
  const p = lms[i];
  return !!p && p.visibility >= min;
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export interface CameraTransform {
  scale: number;
  cx: number;
  cy: number;
  yaw: number;
  pitch: number;
  origin: V3;
}

/**
 * Orthographic three-quarter projection used by the replay studio.
 * Rotates around Y (yaw) then X (pitch), then scales to canvas pixels.
 */
export function projectWorld(
  p: V3,
  cam: CameraTransform,
  width: number,
  height: number,
): { x: number; y: number; depth: number } {
  const dx = p.x - cam.origin.x;
  const dy = p.y - cam.origin.y;
  const dz = p.z - cam.origin.z;
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const x1 = dx * cy + dz * sy;
  const z1 = -dx * sy + dz * cy;
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const y2 = dy * cp - z1 * sp;
  const z2 = dy * sp + z1 * cp;
  return {
    x: width / 2 + x1 * cam.scale + cam.cx,
    y: height / 2 + y2 * cam.scale + cam.cy,
    depth: z2,
  };
}

/** Joint angle triplets used across analyzers. */
export const JOINT_TRIPLETS = {
  leftKnee: [23, 25, 27],
  rightKnee: [24, 26, 28],
  leftHip: [11, 23, 25],
  rightHip: [12, 24, 26],
  leftShoulder: [23, 11, 13],
  rightShoulder: [24, 12, 14],
  leftElbow: [11, 13, 15],
  rightElbow: [12, 14, 16],
  leftAnkle: [25, 27, 31],
  rightAnkle: [26, 28, 32],
} as const;

export function worldAngle(world: Landmark[], triplet: readonly [number, number, number]): number {
  const [a, b, c] = triplet;
  return angleDeg(get(world, a), get(world, b), get(world, c));
}

export function imagePoint(lms: Landmark[], i: number): { x: number; y: number } {
  const p = get(lms, i);
  return { x: p.x, y: p.y };
}

export function imageDistance(lms: Landmark[], a: number, b: number): number {
  const p = get(lms, a);
  const q = get(lms, b);
  return Math.hypot(p.x - q.x, p.y - q.y);
}

/** Trunk angle from vertical measured in metric world space. */
export function torsoLean(frame: PoseFrame): number {
  const w = frame.world;
  const hip = mid(get(w, 23), get(w, 24));
  const shoulder = mid(get(w, 11), get(w, 12));
  return leanDeg(hip, shoulder);
}

export function kneeVisibility(frame: PoseFrame, side: 'left' | 'right'): boolean {
  const [hip, knee, ankle] = side === 'left' ? [23, 25, 27] : [24, 26, 28];
  return visible(frame.world, hip, 0.35) && visible(frame.world, knee, 0.35) && visible(frame.world, ankle, 0.35);
}

export function pelvisBasis(frame: PoseFrame): {
  left: V3;
  up: V3;
  forward: V3;
  frontalScore: number;
} {
  const w = frame.world;
  const hL = get(w, 23);
  const hR = get(w, 24);
  const sMid = mid(get(w, 11), get(w, 12));
  const hMid = mid(hL, hR);
  const rawLeft = sub(hL, hR);
  const rawUp = sub(sMid, hMid);
  const left = length(rawLeft) > 1e-4 ? norm(rawLeft) : { x: 1, y: 0, z: 0 };
  const up = length(rawUp) > 1e-4 ? norm(rawUp) : { x: 0, y: -1, z: 0 };
  const fwdRaw = cross(left, up);
  const forward = length(fwdRaw) > 1e-4 ? norm(fwdRaw) : { x: 0, y: 0, z: -1 };
  const dx = hL.x - hR.x;
  const dz = hL.z - hR.z;
  const frontalScore = Math.abs(dx) / (Math.hypot(dx, dz) || 1);
  return { left, up, forward, frontalScore };
}

/**
 * 3D frontal-plane knee valgus as a fraction of metric hip width.
 * Measures inward medial knee displacement relative to the hip-ankle line along the pelvis axis.
 * Returns NaN when occluded or when camera angle is predominantly sagittal (side view).
 */
export function valgusRatio(frame: PoseFrame, side: 'left' | 'right'): number {
  const oppHipIdx = side === 'left' ? 24 : 23;
  if (!kneeVisibility(frame, side) || !visible(frame.world, oppHipIdx, 0.35)) {
    return Number.NaN;
  }
  const basis = pelvisBasis(frame);
  if (basis.frontalScore < 0.78) {
    return Number.NaN;
  }

  const w = frame.world;
  const hip = get(w, side === 'left' ? 23 : 24);
  const knee = get(w, side === 'left' ? 25 : 26);
  const ankle = get(w, side === 'left' ? 27 : 28);
  const hipWidth = Math.max(0.14, dist(get(w, 23), get(w, 24)));

  const spanVec = sub(ankle, hip);
  const spanLen2 = dot(spanVec, spanVec) || 1e-4;
  const t = clamp(dot(sub(knee, hip), spanVec) / spanLen2, 0, 1);
  const refPoint = add(hip, mul(spanVec, t));
  const toMidline = side === 'left' ? -1 : 1;
  const inward = dot(sub(knee, refPoint), basis.left) * toMidline;
  return Math.max(0, inward) / hipWidth;
}

/** Hip height difference as a fraction of shoulder width, in metric space. */
export function hipAsymmetry(frame: PoseFrame): number {
  const w = frame.world;
  if (
    !visible(w, 11, 0.35) ||
    !visible(w, 12, 0.35) ||
    !visible(w, 23, 0.35) ||
    !visible(w, 24, 0.35)
  ) {
    return Number.NaN;
  }
  if (pelvisBasis(frame).frontalScore < 0.78) {
    return Number.NaN;
  }
  const sL = get(w, 11);
  const sR = get(w, 12);
  const hL = get(w, 23);
  const hR = get(w, 24);
  const width = Math.hypot(sL.x - sR.x, sL.z - sR.z) || 0.38;
  return Math.abs(hL.y - hR.y) / width;
}

/**
 * Shoulder-to-ear distance relative to shoulder width.
 * Shrugging reduces the distance, so lower values mean more elevation.
 * Returns NaN when shoulders or ears lack visibility.
 */
export function shoulderElevation(frame: PoseFrame): number {
  const w = frame.world;
  if (!visible(w, 11, 0.35) || !visible(w, 12, 0.35) || (!visible(w, 7, 0.3) && !visible(w, 8, 0.3))) {
    return Number.NaN;
  }
  const sL = get(w, 11);
  const sR = get(w, 12);
  const eL = get(w, 7);
  const eR = get(w, 8);
  const width = Math.hypot(sL.x - sR.x, sL.z - sR.z) || 0.38;
  const dists: number[] = [];
  if (visible(w, 7, 0.3)) dists.push(Math.abs(sL.y - eL.y));
  if (visible(w, 8, 0.3)) dists.push(Math.abs(sR.y - eR.y));
  if (!dists.length) return Number.NaN;
  return average(dists) / width;
}

export function headCenterLandmark(frame: PoseFrame): Landmark {
  const img = frame.landmarks;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const i of [0, 7, 8]) {
    const p = get(img, i);
    x += p.x;
    y += p.y;
    z += p.z;
  }
  return { x: x / 3, y: y / 3, z: z / 3, visibility: 1 };
}

export function derivePose(frame: PoseFrame): DerivedPose {
  const lms = frame.landmarks;
  const shoulderMid = land(mid(get(lms, 11), get(lms, 12)));
  const hipMid = land(mid(get(lms, 23), get(lms, 24)));
  const headCenter = headCenterLandmark(frame);
  const ankleMid = mid(get(lms, 27), get(lms, 28));
  return {
    headCenter,
    neck: shoulderMid,
    pelvis: hipMid,
    shoulderMid,
    hipMid,
    shoulderWidth: imageDistance(lms, 11, 12),
    hipWidth: imageDistance(lms, 23, 24),
    bodyHeight: dist(headCenter, ankleMid),
  };
}
