import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DISCLAIMER,
  EXERCISE_BY_ID,
  FpsTracker,
  makeDemoCapture,
  mapCameraError,
  parseLandmarkClip,
  PhysioAgent,
  planAdaptiveRemaining,
  planVideoSampleTimes,
  RED_FLAG_ANSWER,
  RULES,
  runClipHeadlessly,
  type ExerciseId,
  type FaultCode,
  type SessionContext,
} from '../src/sdk';
import { plural } from '../src/ui/format';

const ctx: SessionContext = {
  profileName: 'Tester',
  exerciseId: 'squat',
  exerciseName: 'Bodyweight Squat',
  reps: 3,
  goodReps: 2,
  avgRom: 74,
  dominantFault: 'SHALLOW_DEPTH',
  rehab: false,
  lastRep: null,
  weeklyAccuracy: 50,
  weeklySessions: 1,
  recentFaults: ['SHALLOW_DEPTH'],
};

describe('backside hardening', () => {
  it('reports every fault against the exact RULES target (trigger == copy)', () => {
    const cases: Array<{ exercise: ExerciseId; fault: FaultCode; target: number }> = [
      { exercise: 'squat', fault: 'SHALLOW_DEPTH', target: RULES.squat.depthTarget(false) },
      { exercise: 'squat', fault: 'TORSO_COLLAPSE', target: RULES.squat.torsoLeanMax },
      { exercise: 'squat', fault: 'KNEE_VALGUS', target: RULES.squat.valgusMax },
      { exercise: 'armRaise', fault: 'INCOMPLETE_ROM', target: RULES.armRaise.peakTarget(false) },
      { exercise: 'armRaise', fault: 'SHOULDER_SHRUG', target: RULES.armRaise.shrugMinRatio },
      { exercise: 'armRaise', fault: 'EXCESSIVE_ELBOW_BEND', target: RULES.armRaise.elbowMinDeg },
      { exercise: 'armRaise', fault: 'ASYMMETRIC_RAISE', target: RULES.armRaise.asymMaxDeg },
      { exercise: 'kneeExtension', fault: 'INCOMPLETE_EXTENSION', target: RULES.kneeExtension.extensionTarget(false) },
      { exercise: 'kneeExtension', fault: 'HIP_COMPENSATION', target: RULES.kneeExtension.torsoLeanMax },
      { exercise: 'kneeExtension', fault: 'TOO_FAST_ECCENTRIC', target: RULES.kneeExtension.minEccentricMs },
      { exercise: 'lunge', fault: 'TORSO_COLLAPSE', target: RULES.lunge.torsoLeanMax },
      { exercise: 'lunge', fault: 'KNEE_VALGUS', target: RULES.lunge.valgusMax },
      { exercise: 'lunge', fault: 'KNEE_OVER_TOES', target: RULES.lunge.overToesMax },
    ];

    for (const c of cases) {
      const capture = makeDemoCapture({ exercise: c.exercise, fault: c.fault });
      const found = capture.result.faults.find((f) => f.code === c.fault);
      expect(found, `expected ${c.fault} to trigger on ${c.exercise}`).toBeTruthy();
      expect(found!.target).toBeCloseTo(c.target, 6);
    }
  });

  it('provides finite metrics for every focus joint that renders an angle arc', () => {
    const arcJoints = new Set([
      'leftKnee',
      'rightKnee',
      'leftHip',
      'rightHip',
      'leftShoulder',
      'rightShoulder',
      'leftElbow',
      'rightElbow',
    ]);
    for (const exercise of ['squat', 'armRaise', 'kneeExtension', 'lunge'] as const) {
      const capture = makeDemoCapture({ exercise });
      const focus = EXERCISE_BY_ID[exercise].joints.filter((joint) => arcJoints.has(joint));
      expect(focus.length).toBeGreaterThan(0);
      for (const joint of focus) {
        const hasValue = capture.frames.some((frame) => Number.isFinite(frame.angles[joint]));
        expect(hasValue, `${exercise}: ${joint} has no finite metric for its angle arc`).toBe(true);
      }
    }
  });

  it('counts explicitly reported dropped frames and resets them', () => {
    const fps = new FpsTracker();
    fps.markDropped();
    fps.markDropped(3);
    expect(fps.droppedFrames).toBe(4);
    fps.reset();
    expect(fps.droppedFrames).toBe(0);
  });

  it('plans bounded, monotonic video sample times and adapts to slow inference', () => {
    const times = planVideoSampleTimes(7100, 30);
    expect(times.length).toBeGreaterThan(100);
    expect(times.length).toBeLessThanOrEqual(900);
    expect(times[0]).toBe(0);
    expect(times[times.length - 1]).toBeLessThanOrEqual(7100);
    for (let i = 1; i < times.length; i += 1) {
      expect(times[i]).toBeGreaterThan(times[i - 1]);
    }

    const capped = planVideoSampleTimes(10 * 60 * 1000, 30, 50);
    expect(capped.length).toBeLessThanOrEqual(50);

    const slow = planAdaptiveRemaining({ fromMs: 100, durationMs: 7100, avgLatencyMs: 1000 });
    const fast = planAdaptiveRemaining({ fromMs: 100, durationMs: 7100, avgLatencyMs: 15 });
    expect(slow.length).toBeGreaterThanOrEqual(3);
    expect(slow.length).toBeLessThan(fast.length);
    for (let i = 1; i < slow.length; i += 1) {
      expect(slow[i]).toBeGreaterThan(slow[i - 1]);
    }
  });

  it('pluralises counts correctly', () => {
    expect(plural(1, 'session')).toBe('1 session');
    expect(plural(0, 'session')).toBe('0 sessions');
    expect(plural(2, 'set')).toBe('2 sets');
    expect(plural(3, 'frame')).toBe('3 frames');
  });

  it('maps camera errors to distinct recoverable engine errors', () => {
    const named = (name: string) => Object.assign(new Error(name), { name });
    expect(mapCameraError(named('NotAllowedError')).code).toBe('CAMERA_DENIED');
    expect(mapCameraError(named('NotFoundError')).code).toBe('NO_CAMERA');
    expect(mapCameraError(named('NotReadableError')).code).toBe('CAMERA_BUSY');
  });

  it('escalates red flags and keeps the offline physio engine grounded', async () => {
    const agent = new PhysioAgent();
    const red = agent.localAnswer('I felt a sharp pain with swelling after the set', ctx);
    expect(red.redFlag).toBe(true);
    expect(red.text).toBe(RED_FLAG_ANSWER);

    const safe = await agent.ask('Why do my knees cave in?', ctx);
    expect(safe.redFlag).toBe(false);
    expect(safe.source).toBe('offline');
    expect(safe.text).toContain(DISCLAIMER);
    expect(safe.text.toLowerCase()).toContain('valgus');
  });

  it('falls back to the offline answer when the configured LLM base URL is invalid', async () => {
    const agent = new PhysioAgent();
    agent.saveLlm({ apiKey: 'test-key', baseUrl: 'not a url', model: 'test-model' });
    expect(agent.llmEnabled).toBe(true);
    const answer = await agent.ask('How should I progress?', ctx);
    expect(answer.source).toBe('offline');
    expect(answer.text).toContain('Online model unavailable');
    expect(answer.text).toContain(DISCLAIMER);
  });

  it('validates malformed backup JSON instead of trusting it', () => {
    expect(() => parseLandmarkClip('{"frames":[]}')).toThrow();
  });

  describe('optional real fixtures for the other exercises', () => {
    const dir = path.resolve(process.cwd(), 'tests/fixtures');
    const exercises: ExerciseId[] = ['armRaise', 'kneeExtension', 'lunge'];

    for (const exercise of exercises) {
      const matches = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.startsWith(`${exercise}-`) && f.endsWith('.json'))
        : [];

      if (!matches.length) {
        it.skip(`${exercise} real fixture regression (add tests/fixtures/${exercise}-*.json)`, () => {});
        continue;
      }

      it(`passes regression checks on real ${exercise} fixtures`, () => {
        for (const file of matches) {
          const clip = parseLandmarkClip(fs.readFileSync(path.join(dir, file), 'utf8'));
          const report = runClipHeadlessly(clip);
          expect(report.frameCount).toBeGreaterThanOrEqual(10);
          expect(report.reps.length).toBeGreaterThanOrEqual(1);
        }
      });
    }
  });
});
