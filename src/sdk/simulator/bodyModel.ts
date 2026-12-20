import { LM, type Landmark, type PoseFrame } from '../types';
import { norm, dot, sub, mul, add, smoothstep } from '../../core/geometry';

const THIGH = 0.43;
const SHIN = 0.43;
const TORSO = 0.5;
const UPPER_ARM = 0.29;
const FOREARM = 0.255;
const HIP_HALF = 0.1;
const SHOULDER_HALF = 0.19;
/** normalized-image scale for a body roughly 1.7m tall */
const IMG_SCALE_Y = 0.42;
const IMG_SCALE_X = 0.42 * (9 / 16);

export interface BodyParams {
  leftKnee: number;
  rightKnee: number;
  torsoLean: number;
  /** meters of inward knee travel, per side */
  valgusL: number;
  valgusR: number;
  abductionL: number;
  abductionR: number;
  elbowBend: number;
  /** meters the shoulders rise toward the ears */
  shrug: number;
  /** meters the knee travels ahead of the toes */
  kneeOverToes: number;
  /** 0 = standing, 1 = fully seated height offset */
  seat: number;
  sway: number;
  jitter: number;
  tMs: number;
}

export const neutralParams = (): BodyParams => ({
  leftKnee: 172,
  rightKnee: 172,
  torsoLean: 7,
  valgusL: 0,
  valgusR: 0,
  abductionL: 12,
  abductionR: 12,
  elbowBend: 178,
  shrug: 0,
  kneeOverToes: 0,
  seat: 0,
  sway: 0,
  jitter: 0,
  tMs: 0,
});

const deg = (d: number) => (d * Math.PI) / 180;

function legD(kneeAngle: number): number {
  const theta = deg(Math.max(20, Math.min(179, kneeAngle)));
  const L = (THIGH + SHIN) / 2;
  return Math.sqrt(2 * L * L * (1 - Math.cos(theta)));
}

interface Vec {
  x: number;
  y: number;
  z: number;
}

function kneePosition(hip: Vec, ankle: Vec, kneeAngle: number, valgus: number, side: 1 | -1): Vec {
  const d = legD(kneeAngle);
  const dir = norm(sub(ankle, hip));
  const forward: Vec = { x: 0, y: 0, z: -1 };
  const perpRaw = sub(forward, mul(dir, dot(forward, dir)));
  const perp = norm(perpRaw);
  const a = d / 2;
  const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  const base = add(hip, mul(dir, a));
  const knee = add(base, mul(perp, h));
  // Valgus travels toward the body midline (+x is the subject's left).
  knee.x -= side * valgus;
  return knee;
}

export function buildPose(p: BodyParams): { image: Landmark[]; world: Landmark[] } {
  const j = p.jitter;
  const wob = (k: number) => Math.sin(p.tMs / 640 + k) * j;

  const dAvg = (legD(p.leftKnee) + legD(p.rightKnee)) / 2;
  const seatDrop = p.seat * 0.12;
  const ankleY = 0.86 - seatDrop;
  const hipY = ankleY - dAvg;

  const hipL: Vec = { x: HIP_HALF + p.sway * 0.01, y: hipY + wob(0) * 0.4, z: 0 };
  const hipR: Vec = { x: -HIP_HALF + p.sway * 0.01, y: hipY + wob(1) * 0.4, z: 0 };
  const ankleL: Vec = { x: HIP_HALF + 0.012, y: ankleY, z: 0.01 };
  const ankleR: Vec = { x: -HIP_HALF - 0.012, y: ankleY, z: 0.01 };

  const kneeL = kneePosition(hipL, ankleL, p.leftKnee, p.valgusL, 1);
  const kneeR = kneePosition(hipR, ankleR, p.rightKnee, p.valgusR, -1);
  kneeL.z -= p.kneeOverToes;
  kneeR.z -= p.kneeOverToes;

  const lean = deg(p.torsoLean);
  const hipMid: Vec = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2, z: 0 };
  const shoulderMid: Vec = {
    x: hipMid.x + wob(2) * 0.3,
    y: hipMid.y - TORSO * Math.cos(lean),
    z: hipMid.z - TORSO * Math.sin(lean),
  };
  const shoulderL: Vec = {
    x: shoulderMid.x + SHOULDER_HALF,
    y: shoulderMid.y - p.shrug,
    z: shoulderMid.z,
  };
  const shoulderR: Vec = {
    x: shoulderMid.x - SHOULDER_HALF,
    y: shoulderMid.y - p.shrug,
    z: shoulderMid.z,
  };

  const headCenter: Vec = {
    x: shoulderMid.x + wob(3) * 0.2,
    y: shoulderMid.y - 0.19,
    z: shoulderMid.z - 0.02,
  };

  const arm = (shoulder: Vec, abduction: number, side: 1 | -1) => {
    const phi = deg(abduction);
    const upper: Vec = { x: side * Math.sin(phi), y: Math.cos(phi), z: 0 };
    const elbow = add(shoulder, mul(upper, UPPER_ARM));
    const bend = deg(180 - p.elbowBend) * side;
    const cos = Math.cos(bend);
    const sin = Math.sin(bend);
    const fore: Vec = {
      x: upper.x * cos - upper.y * sin,
      y: upper.x * sin + upper.y * cos,
      z: upper.z,
    };
    const wrist = add(elbow, mul(fore, FOREARM));
    return { elbow, wrist, fore };
  };

  const leftArm = arm(shoulderL, p.abductionL, 1);
  const rightArm = arm(shoulderR, p.abductionR, -1);

  const at = (v: Vec, visibility = 1): Landmark => ({
    x: v.x,
    y: v.y,
    z: v.z,
    visibility,
  });

  const world: Landmark[] = new Array(33);
  const setWorld = (index: number, v: Vec, vis = 1) => {
    world[index] = at(v, vis);
  };

  setWorld(LM.nose, { x: headCenter.x, y: headCenter.y + 0.005, z: headCenter.z - 0.085 }, 0.99);
  for (let i = 1; i <= 6; i++) {
    const side = i <= 3 ? 1 : -1;
    const k = i <= 3 ? i : i - 3;
    setWorld(i, {
      x: headCenter.x + side * (0.012 + k * 0.014),
      y: headCenter.y - 0.018,
      z: headCenter.z - 0.078,
    }, 0.98);
  }
  setWorld(LM.leftEar, { x: headCenter.x + 0.083, y: headCenter.y, z: headCenter.z + 0.005 }, 0.96);
  setWorld(LM.rightEar, { x: headCenter.x - 0.083, y: headCenter.y, z: headCenter.z + 0.005 }, 0.96);
  setWorld(LM.leftMouth, { x: headCenter.x + 0.028, y: headCenter.y + 0.05, z: headCenter.z - 0.078 }, 0.94);
  setWorld(LM.rightMouth, { x: headCenter.x - 0.028, y: headCenter.y + 0.05, z: headCenter.z - 0.078 }, 0.94);

  setWorld(LM.leftShoulder, shoulderL);
  setWorld(LM.rightShoulder, shoulderR);
  setWorld(LM.leftElbow, leftArm.elbow);
  setWorld(LM.rightElbow, rightArm.elbow);
  setWorld(LM.leftWrist, leftArm.wrist);
  setWorld(LM.rightWrist, rightArm.wrist);

  const hand = (wrist: Vec, fore: Vec, side: 1 | -1) => {
    const tip = add(wrist, mul(fore, 0.075));
    const across: Vec = { x: side * 0.025, y: 0, z: 0 };
    setWorld(LM.leftPinky + (side === 1 ? 0 : 1), { x: tip.x + across.x, y: tip.y, z: tip.z }, 0.9);
    setWorld(LM.leftIndex + (side === 1 ? 0 : 1), { x: tip.x - across.x, y: tip.y, z: tip.z }, 0.9);
    setWorld(LM.leftThumb + (side === 1 ? 0 : 1), { x: wrist.x, y: wrist.y + 0.03, z: wrist.z + 0.02 }, 0.88);
  };
  hand(leftArm.wrist, leftArm.fore, 1);
  hand(rightArm.wrist, rightArm.fore, -1);

  setWorld(LM.leftHip, hipL);
  setWorld(LM.rightHip, hipR);
  setWorld(LM.leftKnee, kneeL);
  setWorld(LM.rightKnee, kneeR);
  setWorld(LM.leftAnkle, ankleL);
  setWorld(LM.rightAnkle, ankleR);
  setWorld(LM.leftHeel, { x: ankleL.x, y: ankleL.y + 0.035, z: 0.06 }, 0.96);
  setWorld(LM.rightHeel, { x: ankleR.x, y: ankleR.y + 0.035, z: 0.06 }, 0.96);
  setWorld(LM.leftFootIndex, { x: ankleL.x, y: ankleL.y + 0.02, z: -0.29 }, 0.95);
  setWorld(LM.rightFootIndex, { x: ankleR.x, y: ankleR.y + 0.02, z: -0.29 }, 0.95);

  for (let i = 0; i < 33; i++) {
    if (!world[i]) world[i] = { x: 0, y: 0, z: 0, visibility: 0 };
  }

  const image: Landmark[] = world.map((w) => ({
    x: 0.5 + w.x * IMG_SCALE_X,
    y: 0.5 + w.y * IMG_SCALE_Y,
    z: w.z * IMG_SCALE_X,
    visibility: w.visibility,
  }));

  return { image, world };
}

export function syntheticFrame(params: BodyParams, timestamp: number): PoseFrame {
  const { image, world } = buildPose(params);
  return { timestamp, landmarks: image, world };
}

/** Smooth 0..1..0 movement profile with a short hold at the peak. */
export function repPhase(p: number): number {
  if (p < 0.1) return 0;
  if (p < 0.46) return smoothstep(0.1, 0.46, p);
  if (p < 0.56) return 1;
  if (p < 0.95) return 1 - smoothstep(0.56, 0.95, p);
  return 0;
}
