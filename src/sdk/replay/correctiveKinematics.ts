import {
  add,
  clamp,
  deg2rad,
  dist,
  dot,
  length,
  lerp,
  mid,
  mul,
  norm,
  sub,
} from '../../core/geometry';
import { LM, type CapturedRep, type FaultCode, type Landmark, type Metrics, type V3 } from '../types';

export interface CorrectionTargets {
  kneeAngle: number;
  torsoLean: number;
  valgus: number;
  abduction: number;
  elbowBend: number;
  hipFlex: number;
}

export interface CorrectionPlan {
  faults: FaultCode[];
  targets: CorrectionTargets;
  startKnee: number;
  minKnee: number;
  startAbduction: number;
  peakAbduction: number;
  peakLean: number;
  peakValgus: number;
  minElbow: number;
  peakShrug: number;
  rehab: boolean;
}

const has = (faults: FaultCode[], code: FaultCode) => faults.includes(code);

export function planFromCapture(capture: CapturedRep): CorrectionPlan {
  const { result, frames } = capture;
  const faults = result.faults.map((f) => f.code);
  const rehab = result.rehab;

  const knees: number[] = [];
  const abductions: number[] = [];
  const leans: number[] = [];
  const valgus: number[] = [];
  const elbows: number[] = [];
  const shrugs: number[] = [];

  for (const frame of frames) {
    const a: Metrics = frame.angles;
    if (Number.isFinite(a.knee)) knees.push(a.knee);
    if (Number.isFinite(a.abduction)) abductions.push(a.abduction);
    if (Number.isFinite(a.torso)) leans.push(a.torso);
    if (Number.isFinite(a.valgus)) valgus.push(a.valgus);
    if (Number.isFinite(a.elbow)) elbows.push(a.elbow);
    if (Number.isFinite(a.shrug)) shrugs.push(a.shrug);
  }

  return {
    faults,
    targets: {
      kneeAngle: rehab ? 132 : 115,
      torsoLean: rehab ? 28 : 22,
      valgus: 0,
      abduction: rehab ? 100 : 130,
      elbowBend: 165,
      hipFlex: 100,
    },
    startKnee: knees[0] ?? 172,
    minKnee: knees.length ? Math.min(...knees) : 100,
    startAbduction: abductions[0] ?? 14,
    peakAbduction: abductions.length ? Math.max(...abductions) : 160,
    peakLean: leans.length ? Math.max(...leans) : 0,
    peakValgus: valgus.length ? Math.max(...valgus) : 0,
    minElbow: elbows.length ? Math.min(...elbows) : 180,
    peakShrug: shrugs.length ? Math.min(...shrugs) : 1,
    rehab,
  };
}

function cloneLandmarks(lms: Landmark[]): Landmark[] {
  return lms.map((p) => ({ ...p }));
}

function rotateAboutAxis(v: V3, axis: V3, angle: number): V3 {
  const a = norm(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = dot(a, v);
  const cross: V3 = {
    x: a.y * v.z - a.z * v.y,
    y: a.z * v.x - a.x * v.z,
    z: a.x * v.y - a.y * v.x,
  };
  return {
    x: v.x * c + cross.x * s + a.x * d * (1 - c),
    y: v.y * c + cross.y * s + a.y * d * (1 - c),
    z: v.z * c + cross.z * s + a.z * d * (1 - c),
  };
}

function kneeAngleAt(hip: V3, knee: V3, ankle: V3): number {
  const u = sub(hip, knee);
  const w = sub(ankle, knee);
  const denom = length(u) * length(w) || 1;
  return (Math.acos(clamp(dot(u, w) / denom, -1, 1)) * 180) / Math.PI;
}

function moveGroup(lms: Landmark[], indices: number[], delta: V3): void {
  for (const i of indices) {
    if (!lms[i]) continue;
    lms[i] = { ...lms[i], x: lms[i].x + delta.x, y: lms[i].y + delta.y, z: lms[i].z + delta.z };
  }
}

const UPPER_BODY = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
/** Head, arms, shoulders and pelvis: everything that descends with the hips. */
const PELVIS_AND_ABOVE = [...UPPER_BODY, LM.leftHip, LM.rightHip];

/** Places a joint with true 3D two-link IK, keeping the original sagittal direction. */
function solveKnee(hip: V3, ankle: V3, oldKnee: V3, l1: number, l2: number): V3 {
  const dir = norm(sub(ankle, hip));
  const d = Math.max(1e-4, dist(hip, ankle));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const base = add(hip, mul(dir, a));
  const off = sub(oldKnee, base);
  const perpRaw = sub(off, mul(dir, dot(off, dir)));
  const perp = length(perpRaw) > 1e-5 ? norm(perpRaw) : { x: 0, y: 0, z: -1 };
  return add(base, mul(perp, h));
}

export interface FrameCorrection {
  landmarks: Landmark[];
  correctedKnee: number;
  correctedLean: number;
}

/**
 * Corrects one recorded frame. Depth is corrected along the athlete's own
 * femur/tibia lengths; trunk lean rotates about the hip anchor; valgus is
 * resolved onto the hip-ankle line while preserving shin length.
 */
export function correctFrame(
  world: Landmark[],
  angles: Metrics,
  plan: CorrectionPlan,
): FrameCorrection {
  const out = cloneLandmarks(world);
  const faults = plan.faults;

  // ---- Depth -------------------------------------------------------------
  if (has(faults, 'SHALLOW_DEPTH') && Number.isFinite(angles.knee)) {
    const current = angles.knee;
    const { targets } = plan;
    if (current > targets.kneeAngle && current < 158) {
      const span = plan.startKnee - plan.minKnee || 1;
      const r = clamp((current - plan.minKnee) / span, 0, 1);
      const targetAngle = targets.kneeAngle + (plan.startKnee - targets.kneeAngle) * r;

      let delta: V3 = { x: 0, y: 0, z: 0 };
      let legs = 0;
      const bones: Partial<Record<'left' | 'right', { l1: number; l2: number }>> = {};
      for (const side of ['left', 'right'] as const) {
        const hipI = side === 'left' ? LM.leftHip : LM.rightHip;
        const kneeI = side === 'left' ? LM.leftKnee : LM.rightKnee;
        const ankleI = side === 'left' ? LM.leftAnkle : LM.rightAnkle;
        const hip = out[hipI];
        const knee = out[kneeI];
        const ankle = out[ankleI];
        if (!hip || !knee || !ankle) continue;
        const l1 = dist(hip, knee);
        const l2 = dist(knee, ankle);
        bones[side] = { l1, l2 };
        const dTarget = Math.sqrt(
          Math.max(0, l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(deg2rad(targetAngle))),
        );
        // Shift the pelvis toward the planted foot along the hip-ankle line by
        // exactly the span the target angle requires, preserving bone lengths.
        const span = dist(hip, ankle) || 1e-4;
        const sink = Math.max(0, span - dTarget);
        delta = add(delta, mul(sub(ankle, hip), sink / span));
        legs += 1;
      }
      if (legs > 0) {
        moveGroup(out, PELVIS_AND_ABOVE, mul(delta, 1 / legs));

        for (const side of ['left', 'right'] as const) {
          const hipI = side === 'left' ? LM.leftHip : LM.rightHip;
          const kneeI = side === 'left' ? LM.leftKnee : LM.rightKnee;
          const ankleI = side === 'left' ? LM.leftAnkle : LM.rightAnkle;
          const hip = out[hipI];
          const knee = out[kneeI];
          const ankle = out[ankleI];
          const bone = bones[side];
          if (!hip || !knee || !ankle || !bone) continue;
          out[kneeI] = { ...out[kneeI], ...solveKnee(hip, ankle, knee, bone.l1, bone.l2) };
        }
      }
    }
  }

  // ---- Trunk -------------------------------------------------------------
  if (has(faults, 'TORSO_COLLAPSE')) {
    const hipMid = mid(out[LM.leftHip], out[LM.rightHip]);
    const shoulderMid = mid(out[LM.leftShoulder], out[LM.rightShoulder]);
    const rawHipAxis = sub(out[LM.leftHip], out[LM.rightHip]);
    const rotAxis = length(rawHipAxis) > 1e-4 ? norm(rawHipAxis) : { x: 1, y: 0, z: 0 };
    const d = sub(shoulderMid, hipMid);
    const currentLean = (Math.atan2(Math.hypot(d.x, d.z), -d.y + 1e-6) * 180) / Math.PI;
    if (currentLean > plan.targets.torsoLean + 1) {
      const delta = deg2rad(currentLean - plan.targets.torsoLean);
      const posShoulder = add(hipMid, rotateAboutAxis(d, rotAxis, delta));
      const negShoulder = add(hipMid, rotateAboutAxis(d, rotAxis, -delta));
      const posLean = Math.atan2(Math.hypot(posShoulder.x - hipMid.x, posShoulder.z - hipMid.z), -(posShoulder.y - hipMid.y) + 1e-6);
      const negLean = Math.atan2(Math.hypot(negShoulder.x - hipMid.x, negShoulder.z - hipMid.z), -(negShoulder.y - hipMid.y) + 1e-6);
      const signedDelta = posLean <= negLean ? delta : -delta;
      for (const i of UPPER_BODY) {
        const p = out[i];
        if (!p) continue;
        const rel = sub(p, hipMid);
        out[i] = { ...p, ...add(hipMid, rotateAboutAxis(rel, rotAxis, signedDelta)) };
      }
    }
  }

  // ---- Valgus ------------------------------------------------------------
  if (has(faults, 'KNEE_VALGUS') || has(faults, 'KNEE_OVER_TOES')) {
    const rawLeft = sub(out[LM.leftHip], out[LM.rightHip]);
    const leftAxis = length(rawLeft) > 1e-4 ? norm(rawLeft) : { x: 1, y: 0, z: 0 };
    for (const side of ['left', 'right'] as const) {
      const hipI = side === 'left' ? LM.leftHip : LM.rightHip;
      const kneeI = side === 'left' ? LM.leftKnee : LM.rightKnee;
      const ankleI = side === 'left' ? LM.leftAnkle : LM.rightAnkle;
      const hip = out[hipI];
      const knee = out[kneeI];
      const ankle = out[ankleI];
      if (!hip || !knee || !ankle) continue;
      const spanVec = sub(ankle, hip);
      const spanLen2 = dot(spanVec, spanVec) || 1e-4;
      const t = clamp(dot(sub(knee, hip), spanVec) / spanLen2, 0, 1);
      const refPoint = add(hip, mul(spanVec, t));
      const medialOffset = dot(sub(knee, refPoint), leftAxis);
      const shift = mul(leftAxis, -0.9 * medialOffset);
      const candidate = add(knee, shift);
      // Re-project to maintain femur/tibia length integrity in 3D
      const l1 = dist(hip, knee);
      const l2 = dist(knee, ankle);
      const resolved = solveKnee(hip, ankle, candidate, l1, l2);
      out[kneeI] = { ...knee, ...resolved };
    }
  }

  // ---- Shoulder girdle ---------------------------------------------------
  if (has(faults, 'SHOULDER_SHRUG')) {
    const shift = { x: 0, y: -0.022, z: 0 };
    moveGroup(out, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22], shift);
  }

  // ---- Elbow extension ---------------------------------------------------
  if (has(faults, 'EXCESSIVE_ELBOW_BEND')) {
    for (const side of ['left', 'right'] as const) {
      const shoulderI = side === 'left' ? LM.leftShoulder : LM.rightShoulder;
      const elbowI = side === 'left' ? LM.leftElbow : LM.rightElbow;
      const wristI = side === 'left' ? LM.leftWrist : LM.rightWrist;
      const shoulder = out[shoulderI];
      const elbow = out[elbowI];
      const wrist = out[wristI];
      if (!shoulder || !elbow || !wrist) continue;
      const upper = norm(sub(elbow, shoulder));
      const fore = norm(sub(wrist, elbow));
      const axis = {
        x: upper.y * fore.z - upper.z * fore.y,
        y: upper.z * fore.x - upper.x * fore.z,
        z: upper.x * fore.y - upper.y * fore.x,
      };
      if (length(axis) < 1e-5) continue;
      const current = kneeAngleAt(shoulder, elbow, wrist);
      if (current >= plan.targets.elbowBend - 1) continue;
      const delta = deg2rad(plan.targets.elbowBend - current);
      let best = delta;
      let bestScore = -1;
      for (const sign of [1, -1]) {
        const candidate = rotateAboutAxis(fore, axis, sign * delta);
        const nextWrist = add(elbow, mul(candidate, length(sub(wrist, elbow))));
        const score = kneeAngleAt(shoulder, elbow, nextWrist);
        if (score > bestScore) {
          bestScore = score;
          best = sign * delta;
        }
      }
      const rotated = rotateAboutAxis(fore, axis, best);
      const handDelta = mul(sub(mul(rotated, length(sub(wrist, elbow))), sub(wrist, elbow)), 1);
      const handIndices = side === 'left' ? [15, 17, 19, 21] : [16, 18, 20, 22];
      moveGroup(out, [wristI, ...handIndices], handDelta);
    }
  }

  const correctedKnee = kneeAngleAt(out[LM.leftHip], out[LM.leftKnee], out[LM.leftAnkle]);
  const hipMid: V3 = {
    x: (out[LM.leftHip].x + out[LM.rightHip].x) / 2,
    y: (out[LM.leftHip].y + out[LM.rightHip].y) / 2,
    z: (out[LM.leftHip].z + out[LM.rightHip].z) / 2,
  };
  const shoulderMid: V3 = {
    x: (out[LM.leftShoulder].x + out[LM.rightShoulder].x) / 2,
    y: (out[LM.leftShoulder].y + out[LM.rightShoulder].y) / 2,
    z: (out[LM.leftShoulder].z + out[LM.rightShoulder].z) / 2,
  };
  const sd = sub(shoulderMid, hipMid);
  const correctedLean = (Math.atan2(Math.hypot(sd.x, sd.z), -sd.y) * 180) / Math.PI;

  return { landmarks: out, correctedKnee, correctedLean };
}

export interface CorrectionSummary {
  title: string;
  primaryFault: FaultCode | null;
  lines: Array<{ label: string; from: string; to: string }>;
  jointLabel: string;
}

export function summarizeCorrection(plan: CorrectionPlan): CorrectionSummary {
  const lines: CorrectionSummary['lines'] = [];
  let primary: FaultCode | null = null;

  if (has(plan.faults, 'SHALLOW_DEPTH')) {
    primary = 'SHALLOW_DEPTH';
    lines.push({
      label: 'Knee angle at depth',
      from: `${Math.round(plan.minKnee)}°`,
      to: `${plan.targets.kneeAngle}°`,
    });
  }
  if (has(plan.faults, 'TORSO_COLLAPSE')) {
    primary = primary ?? 'TORSO_COLLAPSE';
    lines.push({
      label: 'Peak trunk lean',
      from: `${Math.round(plan.peakLean)}°`,
      to: `${plan.targets.torsoLean}°`,
    });
  }
  if (has(plan.faults, 'KNEE_VALGUS')) {
    primary = primary ?? 'KNEE_VALGUS';
    lines.push({
      label: 'Inward knee travel',
      from: `${Math.round(plan.peakValgus * 100)}% hip width`,
      to: '0%',
    });
  }
  if (has(plan.faults, 'INCOMPLETE_ROM') || has(plan.faults, 'INCOMPLETE_EXTENSION')) {
    primary = primary ?? 'INCOMPLETE_ROM';
    lines.push({
      label: 'Range achieved',
      from: `${Math.round(plan.peakAbduction)}°`,
      to: `${Math.round(plan.targets.abduction)}°`,
    });
  }
  if (has(plan.faults, 'SHOULDER_SHRUG')) {
    primary = primary ?? 'SHOULDER_SHRUG';
    lines.push({ label: 'Shoulder girdle', from: 'elevated', to: 'depressed' });
  }
  if (has(plan.faults, 'EXCESSIVE_ELBOW_BEND')) {
    primary = primary ?? 'EXCESSIVE_ELBOW_BEND';
    lines.push({
      label: 'Elbow angle',
      from: `${Math.round(plan.minElbow)}°`,
      to: `${plan.targets.elbowBend}°`,
    });
  }
  if (!lines.length) {
    lines.push({ label: 'Movement quality', from: 'reference rep', to: 'optimal pattern' });
  }

  const titles: Partial<Record<FaultCode, string>> = {
    SHALLOW_DEPTH: 'Deepen the squat along your own leg lengths',
    TORSO_COLLAPSE: 'Rebuild an upright trunk from your hip anchor',
    KNEE_VALGUS: 'Return the knee to the hip-ankle line',
    INCOMPLETE_ROM: 'Complete the arc you already own',
    INCOMPLETE_EXTENSION: 'Finish terminal knee extension',
    SHOULDER_SHRUG: 'Depress the shoulder girdle',
    EXCESSIVE_ELBOW_BEND: 'Extend the forearm lever',
  };

  return {
    title: primary ? titles[primary] ?? 'Corrective reference' : 'Corrective reference',
    primaryFault: primary,
    lines,
    jointLabel: jointForFault(primary),
  };
}

export function jointForFault(code: FaultCode | null): string {
  switch (code) {
    case 'SHALLOW_DEPTH':
      return 'Knee / hip';
    case 'TORSO_COLLAPSE':
      return 'Thoracic spine';
    case 'KNEE_VALGUS':
    case 'KNEE_OVER_TOES':
      return 'Knee';
    case 'SHOULDER_SHRUG':
    case 'ASYMMETRIC_RAISE':
      return 'Shoulder girdle';
    case 'EXCESSIVE_ELBOW_BEND':
      return 'Elbow';
    case 'INCOMPLETE_EXTENSION':
    case 'INCOMPLETE_ROM':
      return 'Terminal range';
    default:
      return 'Full chain';
  }
}

/** Clamp helper re-exported for the renderer. */
export const correctionClamp = clamp;
export const correctionLerp = lerp;
