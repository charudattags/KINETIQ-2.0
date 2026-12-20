import { describe, expect, it } from 'vitest';
import {
  angleDeg,
  CalibrationTracker,
  cohortSummary,
  createAnalyzer,
  DISCLAIMER,
  extractRepStrip,
  FpsTracker,
  leanDeg,
  LM,
  MotionRecorder,
  OneEuroFilter,
  parseBackupJson,
  parseLandmarkClip,
  PoseSmoother,
  realSessionsOnly,
  runClipHeadlessly,
  scoreRep,
  summariseWeek,
  SyntheticPoseSource,
  type Landmark,
  type LandmarkClip,
  type PoseFrame,
  type SessionRecord,
} from '../src/sdk';

function makeSyntheticClip(
  exerciseId: 'squat' | 'armRaise' | 'kneeExtension' | 'lunge',
  durationMs = 4200,
  rehab = false,
): LandmarkClip {
  const source = new SyntheticPoseSource(exerciseId, rehab, 0);
  const frames: PoseFrame[] = [];
  for (let t = 0; t <= durationMs; t += 33) {
    frames.push(source.next(t));
  }
  return {
    version: 1,
    exerciseId,
    rehab,
    fps: 30,
    recordedAt: '2026-12-20T00:00:00.000Z',
    frames,
  };
}

describe('MAREY SDK headless compatibility & rules', () => {
  it('exposes the exact required safety disclaimer text', () => {
    expect(DISCLAIMER).toBe(
      'Exercise-support tool, not a replacement for a physiotherapist, especially after surgery. Stop if you feel pain.',
    );
  });

  it('computes 3D joint angles and trunk lean accurately', () => {
    expect(Math.round(angleDeg({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }))).toBe(90);
    expect(Math.round(angleDeg({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }))).toBe(180);
    expect(Math.round(leanDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }))).toBe(0);
    expect(Math.round(leanDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 1 }))).toBe(45);
  });

  it('smooths noisy signal without drifting via OneEuroFilter and PoseSmoother', () => {
    const f = new OneEuroFilter(1.2, 0.015);
    let val = 0;
    for (let i = 0; i < 30; i++) {
      val = f.filter(i % 2 === 0 ? 10 : 12, i / 30);
    }
    expect(val).toBeGreaterThan(10);
    expect(val).toBeLessThan(12);

    const smoother = new PoseSmoother();
    const frame = makeSyntheticClip('squat', 200).frames[0];
    const smoothed = smoother.filter(frame, 0.033);
    expect(smoothed.landmarks).toHaveLength(33);
    expect(smoothed.world).toHaveLength(33);
  });

  it('counts reps and scores reps headlessly across all 4 exercises', () => {
    for (const ex of ['squat', 'armRaise', 'kneeExtension', 'lunge'] as const) {
      const clip = makeSyntheticClip(ex, 4500, false);
      const report = runClipHeadlessly(clip);
      expect(report.totalReps).toBeGreaterThanOrEqual(1);
      expect(report.reps[0].result.score.total).toBeGreaterThanOrEqual(0);
      expect(report.reps[0].result.score.total).toBeLessThanOrEqual(100);
      expect(report.reps[0].strip?.length).toBeGreaterThan(0);
    }
  });

  it('penalizes faults in rep scoring and detects personal bests', () => {
    const clean = scoreRep({
      exerciseId: 'squat',
      faults: [],
      romDeg: 78,
      romTarget: 75,
      peaks: { asym: { first: 0.01, last: 0.01, min: 0.01, max: 0.01 } },
    });
    const faulty = scoreRep({
      exerciseId: 'squat',
      faults: [
        {
          code: 'TORSO_COLLAPSE',
          severity: 'high',
          cue: 'Chest tall',
          message: 'Forward lean',
          measured: 46,
          target: 35,
          unit: 'deg',
          joints: ['leftHip', 'rightHip'],
        },
      ],
      romDeg: 40,
      romTarget: 75,
      peaks: {},
    });
    expect(clean.grade).toBe('clean');
    expect(clean.total).toBeGreaterThan(faulty.total);
    expect(faulty.grade).not.toBe('clean');
  });

  it('maintains chronophotography exposures and strips in MotionRecorder', () => {
    const recorder = new MotionRecorder('squat');
    const analyzer = createAnalyzer('squat');
    const clip = makeSyntheticClip('squat', 4000);
    for (const frame of clip.frames) {
      const out = analyzer.update(frame, frame.timestamp, false);
      recorder.push(frame, out.metrics, out.phase, []);
    }
    expect(recorder.chronoTrail().length).toBeGreaterThan(1);
    expect(recorder.chronoTrail().length).toBeLessThanOrEqual(7);
    const strip = extractRepStrip(
      clip.frames.map((f) => ({
        t: f.timestamp,
        landmarks: f.landmarks,
        world: f.world,
        angles: {},
        phase: 'descending',
        faults: [],
      })),
      6,
    );
    expect(strip).toHaveLength(6);
  });

  it('tracks FPS and triggers tier downgrade when sustained below 24 FPS', () => {
    const tracker = new FpsTracker();
    // Simulate ~15 FPS for 3.5 seconds (1s warmup + >2.2s sustained low FPS)
    for (let t = 0; t <= 3500; t += 67) {
      tracker.tick(t, 45);
    }
    const nextTier = tracker.checkTierDowngrade('cinematic', 3500);
    expect(nextTier).toBe('balanced');
  });

  it('validates calibration lock-in and rejects low light / multiple people', () => {
    const cal = new CalibrationTracker();
    const frame = makeSyntheticClip('squat', 100).frames[0];

    const multi = cal.update(frame, { knee: 172 }, 100, { peopleCount: 2, brightness: 0.6 });
    expect(multi.singlePerson).toBe(false);
    expect(multi.status).toBe('checking');

    const dark = cal.update(frame, { knee: 172 }, 200, { peopleCount: 1, brightness: 0.08 });
    expect(dark.lightingOk).toBe(false);

    cal.update(frame, { knee: 172 }, 300, { peopleCount: 1, brightness: 0.6 });
    const locked = cal.update(frame, { knee: 172 }, 1800, { peopleCount: 1, brightness: 0.6 });
    expect(locked.status).toBe('locked');
    expect(locked.baseline.knee).toBe(172);
  });

  it('excludes seeded records from stats and backup parsing', () => {
    const now = new Date('2026-12-20T10:00:00.000Z');
    const sessions: SessionRecord[] = [
      {
        id: 'seed_1',
        userId: 'u1',
        exerciseId: 'squat',
        dateISO: now.toISOString(),
        totalReps: 20,
        goodReps: 20,
        faultCount: 0,
        avgRomDegrees: 80,
        formAccuracyPct: 100,
        dominantFault: null,
        durationSec: 60,
        faultsByCode: {},
        source: 'seed',
        isSeed: true,
      },
      {
        id: 'real_1',
        userId: 'u1',
        exerciseId: 'squat',
        dateISO: now.toISOString(),
        totalReps: 4,
        goodReps: 2,
        faultCount: 2,
        avgRomDegrees: 65,
        formAccuracyPct: 50,
        bestRepScore: 84,
        dominantFault: 'SHALLOW_DEPTH',
        durationSec: 45,
        faultsByCode: { SHALLOW_DEPTH: 2 },
        source: 'live',
      },
    ];

    expect(realSessionsOnly(sessions)).toHaveLength(1);
    const week = summariseWeek(sessions, now);
    expect(week.totalReps).toBe(4);
    expect(week.accuracy).toBe(50);
    expect(week.bestScore).toBe(84);

    const cohort = cohortSummary(
      [{ id: 'u1', name: 'Tester', tag: 'real', note: '', kind: 'guest', createdAt: now.toISOString() }],
      sessions,
    );
    expect(cohort[0].totalReps).toBe(4);

    const backup = parseBackupJson(
      JSON.stringify({
        profiles: [{ id: 'u1', name: 'Tester', tag: 'real', note: '', kind: 'guest', createdAt: now.toISOString() }],
        sessions,
      }),
    );
    expect(backup.sessions).toHaveLength(1);
    expect(backup.sessions[0].id).toBe('real_1');
  });

  it('validates LandmarkClip JSON parsing cleanly', () => {
    const valid = makeSyntheticClip('squat', 200);
    const parsed = parseLandmarkClip(JSON.stringify(valid));
    expect(parsed.frames.length).toBe(valid.frames.length);
    expect(() => parseLandmarkClip('{"frames":[]}')).toThrow();
  });

  it('rejects shallow standing jitter wobbles and single-arm reaches instead of counting phantom reps', () => {
    // 1. Shallow standing wobble in squat (165 deg -> 144 deg -> 165 deg, rom = 21 < minRom 26)
    const squatAnalyzer = createAnalyzer('squat');
    const makeStandingKneeFrame = (kneeDeg: number, t: number): PoseFrame => {
      const world: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.99 }));
      const rad = ((180 - kneeDeg) * Math.PI) / 180;
      const setLeg = (hipI: number, kneeI: number, ankleI: number, xOff: number) => {
        world[hipI] = { x: xOff, y: 0, z: 0, visibility: 0.99 };
        world[kneeI] = { x: xOff, y: 0.43, z: 0, visibility: 0.99 };
        world[ankleI] = {
          x: xOff,
          y: 0.43 + 0.43 * Math.cos(rad),
          z: 0.43 * Math.sin(rad),
          visibility: 0.99,
        };
      };
      setLeg(LM.leftHip, LM.leftKnee, LM.leftAnkle, 0.1);
      setLeg(LM.rightHip, LM.rightKnee, LM.rightAnkle, -0.1);
      world[LM.leftShoulder] = { x: 0.18, y: -0.5, z: 0, visibility: 0.99 };
      world[LM.rightShoulder] = { x: -0.18, y: -0.5, z: 0, visibility: 0.99 };
      return { timestamp: t, landmarks: world, world };
    };

    const wobbleAngles = [165, 165, 152, 144, 144, 152, 165, 165, 165];
    let squatReps = 0;
    wobbleAngles.forEach((deg, i) => {
      const out = squatAnalyzer.update(makeStandingKneeFrame(deg, i * 120), i * 120, false);
      if (out.rep) squatReps += 1;
    });
    expect(squatReps).toBe(0);

    // 2. Single-arm reach toward camera in armRaise (left up 150 deg, right down 15 deg)
    const armAnalyzer = createAnalyzer('armRaise');
    const makeArmFrame = (leftDeg: number, rightDeg: number, t: number): PoseFrame => {
      const world: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.99 }));
      world[LM.leftHip] = { x: 0.1, y: 0, z: 0, visibility: 0.99 };
      world[LM.rightHip] = { x: -0.1, y: 0, z: 0, visibility: 0.99 };
      world[LM.leftShoulder] = { x: 0.18, y: -0.5, z: 0, visibility: 0.99 };
      world[LM.rightShoulder] = { x: -0.18, y: -0.5, z: 0, visibility: 0.99 };
      const lRad = (leftDeg * Math.PI) / 180;
      const rRad = (rightDeg * Math.PI) / 180;
      world[LM.leftElbow] = {
        x: 0.18 + 0.3 * Math.sin(lRad),
        y: -0.5 + 0.3 * Math.cos(lRad),
        z: 0,
        visibility: 0.99,
      };
      world[LM.rightElbow] = {
        x: -0.18 - 0.3 * Math.sin(rRad),
        y: -0.5 + 0.3 * Math.cos(rRad),
        z: 0,
        visibility: 0.99,
      };
      return { timestamp: t, landmarks: world, world };
    };

    let armReps = 0;
    const reachSeq = [15, 15, 145, 150, 150, 15, 15, 15];
    reachSeq.forEach((deg, i) => {
      const out = armAnalyzer.update(makeArmFrame(deg, 15, i * 150), i * 150, false);
      if (out.rep) armReps += 1;
    });
    expect(armReps).toBe(0);
  });
});
