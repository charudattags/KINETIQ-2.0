import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DISCLAIMER,
  EXERCISE_BY_ID,
  EXERCISES,
  extractRepStrip,
  type CapturedRep,
  type ExerciseId,
  type FaultCode,
  type LandmarkClip,
  type Metrics,
  type MotionTier,
  type RepResult,
  type SessionRecord,
  type StoredRepSummary,
  type UserProfile,
} from '../sdk';
import { useLiveSession } from '../app/hooks/useLiveSession';
import type { Palette } from '../ui/palette';
import type { SkeletonStyle } from '../ui/renderers/skeletonRenderer';
import { runCalibrationLockReveal } from '../ui/motion';
import { HoldStopButton } from '../ui/components/HoldStopButton';
import { OdometerDigits } from '../ui/components/OdometerDigits';
import { RollText } from '../ui/components/RollText';
import { MarkArrow, MarkCross, MarkTarget, MarkTick } from '../ui/components/Marks';
import { plural } from '../ui/format';

export interface LiveSummary {
  reps: number;
  goodReps: number;
  avgRom: number;
  dominantFault: FaultCode | null;
  exerciseId: ExerciseId;
  lastRep: RepResult | null;
}

export interface PendingRunAction {
  kind: 'camera' | 'simulated' | 'clip' | 'video';
  clip?: LandmarkClip;
  videoSource?: File | string;
  exerciseId?: ExerciseId;
  note?: string;
}

interface WorkoutScreenProps {
  profile: UserProfile;
  exercise: ExerciseId;
  onExercise: (id: ExerciseId) => void;
  rehab: boolean;
  onRehab: (value: boolean) => void;
  palette: Palette;
  activeCapture: CapturedRep | null;
  onCapture: (capture: CapturedRep) => void;
  onInspect: (capture: CapturedRep) => void;
  onAsk: (question: string) => void;
  onSaveSession: (session: SessionRecord) => Promise<void> | void;
  onSessionComplete: (session: SessionRecord) => void;
  onSummary: (summary: LiveSummary) => void;
  onOpenSettings: () => void;
  onOpenTestLab: () => void;
  onSaveClip: (clip: LandmarkClip) => void;
  pendingRun: PendingRunAction | null;
  onPendingRunConsumed: () => void;
  angles: boolean;
  autoCalibrate?: boolean;
  skeletonStyle: SkeletonStyle;
  modelQuality: 'full' | 'lite';
  motionTier: MotionTier;
  bestHistoricalScore: number;
  forceGhost: number;
  onAngles: (value: boolean) => void;
  onModelQuality: (quality: 'full' | 'lite') => void;
  onTierChange: (tier: MotionTier) => void;
}

function metricRows(exercise: ExerciseId, metrics: Metrics): Array<{ key: string; label: string; value: string }> {
  const deg = (v: number | undefined) => (Number.isFinite(v) ? `${Math.round(v as number)}°` : '–');
  const pct = (v: number | undefined) => (Number.isFinite(v) ? `${Math.round((v as number) * 100)}%` : '–');
  switch (exercise) {
    case 'squat':
      return [
        { key: 'knee', label: 'Knee flexion', value: deg(metrics.knee) },
        { key: 'torso', label: 'Trunk lean', value: deg(metrics.torso) },
        { key: 'valgus', label: 'Knee track', value: pct(metrics.valgus) },
        { key: 'hip', label: 'Hip flexion', value: deg(metrics.hip) },
      ];
    case 'armRaise':
      return [
        { key: 'l', label: 'Left abduction', value: deg(metrics.leftAbd) },
        { key: 'r', label: 'Right abduction', value: deg(metrics.rightAbd) },
        { key: 'elbow', label: 'Elbow', value: deg(metrics.elbow) },
        { key: 'shrug', label: 'Shoulder height', value: pct(metrics.shrug) },
      ];
    case 'kneeExtension':
      return [
        { key: 'knee', label: 'Knee extension', value: deg(metrics.knee) },
        { key: 'hip', label: 'Hip angle', value: deg(metrics.hip) },
        { key: 'left', label: 'Left knee', value: deg(metrics.leftKnee) },
        { key: 'right', label: 'Right knee', value: deg(metrics.rightKnee) },
      ];
    case 'lunge':
      return [
        { key: 'front', label: 'Front knee', value: deg(metrics.frontKnee) },
        { key: 'torso', label: 'Trunk lean', value: deg(metrics.torso) },
        { key: 'valgus', label: 'Knee track', value: pct(metrics.valgus) },
        { key: 'over', label: 'Knee past toe', value: pct(metrics.overToes) },
      ];
    default:
      return [];
  }
}

function topFault(map: Partial<Record<FaultCode, number>>): FaultCode | null {
  let best: FaultCode | null = null;
  let count = 0;
  for (const [code, value] of Object.entries(map)) {
    if ((value ?? 0) > count) {
      count = value ?? 0;
      best = code as FaultCode;
    }
  }
  return best;
}

function emptyAcc(exercise: ExerciseId, userId: string, rehab = false) {
  return {
    reps: 0,
    good: 0,
    faultCount: 0,
    romSum: 0,
    scoreSum: 0,
    bestScore: 0,
    byCode: {} as Partial<Record<FaultCode, number>>,
    exercise,
    userId,
    rehab,
    startedAt: Date.now(),
    source: 'live' as 'live' | 'clip',
    repSummaries: [] as StoredRepSummary[],
  };
}

export function WorkoutScreen({
  profile,
  exercise,
  onExercise,
  rehab,
  onRehab,
  palette,
  activeCapture,
  onCapture,
  onInspect,
  onAsk,
  onSaveSession,
  onSessionComplete,
  onSummary,
  onOpenSettings,
  onOpenTestLab,
  onSaveClip,
  pendingRun,
  onPendingRunConsumed,
  angles,
  autoCalibrate = true,
  skeletonStyle,
  modelQuality,
  motionTier,
  bestHistoricalScore,
  forceGhost,
  onAngles,
  onModelQuality,
  onTierChange,
}: WorkoutScreenProps) {
  const [mirror, setMirror] = useState(true);
  const [voice, setVoice] = useState(true);
  const [ghostOn, setGhostOn] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [clipNotice, setClipNotice] = useState<string | null>(null);
  const calPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (forceGhost > 0 && activeCapture) setGhostOn(true);
  }, [forceGhost, activeCapture]);

  const meta = EXERCISE_BY_ID[exercise];
  const acc = useRef(emptyAcc(exercise, profile.id, rehab));
  const saveRef = useRef(onSaveSession);
  saveRef.current = onSaveSession;
  const summaryRef = useRef(onSummary);
  summaryRef.current = onSummary;

  const flushSession = useCallback((): SessionRecord | null => {
    const a = acc.current;
    if (a.reps === 0) return null;
    const record: SessionRecord = {
      id: `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      userId: a.userId,
      exerciseId: a.exercise,
      dateISO: new Date().toISOString(),
      totalReps: a.reps,
      goodReps: a.good,
      faultCount: a.faultCount,
      avgRomDegrees: a.romSum / a.reps,
      formAccuracyPct: Math.round((a.good / a.reps) * 100),
      avgScore: Math.round(a.scoreSum / a.reps),
      bestRepScore: a.bestScore,
      dominantFault: topFault(a.byCode),
      durationSec: Math.max(1, Math.round((Date.now() - a.startedAt) / 1000)),
      faultsByCode: { ...a.byCode },
      source: a.source,
      rehab: a.rehab,
      reps: a.repSummaries,
    };
    acc.current = emptyAcc(a.exercise, a.userId, a.rehab);
    void saveRef.current(record);
    return record;
  }, []);

  const handleCapture = (capture: CapturedRep) => {
    const a = acc.current;
    if (a.reps === 0) {
      a.startedAt = Date.now();
      a.exercise = capture.exerciseId;
      a.userId = profile.id;
      a.rehab = capture.result.rehab;
      a.source = capture.source === 'recorded' ? 'clip' : 'live';
    }
    const seqIndex = a.reps + 1;
    const seqCapture: CapturedRep =
      capture.result.index === seqIndex
        ? capture
        : { ...capture, result: { ...capture.result, index: seqIndex } };
    a.reps += 1;
    if (seqCapture.result.good) a.good += 1;
    a.romSum += seqCapture.result.romDeg;
    a.scoreSum += seqCapture.result.score.total;
    a.bestScore = Math.max(a.bestScore, seqCapture.result.score.total);
    a.faultCount += seqCapture.result.faults.length;
    for (const fault of seqCapture.result.faults) {
      a.byCode[fault.code] = (a.byCode[fault.code] ?? 0) + 1;
    }
    a.repSummaries.push({
      index: seqCapture.result.index,
      good: seqCapture.result.good,
      romDeg: seqCapture.result.romDeg,
      depthDeg: seqCapture.result.depthDeg,
      durationMs: seqCapture.result.durationMs,
      score: seqCapture.result.score,
      faults: seqCapture.result.faults.map((f) => f.code),
      faultDetails: seqCapture.result.faults.map((f) => ({
        code: f.code,
        measured: f.measured,
        target: f.target,
        unit: f.unit,
      })),
      strip: seqCapture.strip,
      replayFrames: extractRepStrip(seqCapture.frames, 20),
    });
    onCapture(seqCapture);
    summaryRef.current({
      reps: a.reps,
      goodReps: a.good,
      avgRom: a.romSum / a.reps,
      dominantFault: topFault(a.byCode),
      exerciseId: a.exercise,
      lastRep: seqCapture.result,
    });
  };

  const session = useLiveSession({
    exercise,
    rehab,
    mirror,
    style: skeletonStyle,
    palette,
    voice,
    ghost: ghostOn ? activeCapture : null,
    showAngles: angles,
    modelQuality,
    motionTier,
    bestHistoricalScore,
    onCapture: handleCapture,
    onTierChange,
    onVideoEnded: (clip) => {
      if (clip.frames.length >= 15) {
        onSaveClip(clip);
        setClipNotice(`Video ended. ${plural(clip.frames.length, 'frame')} saved to Lab.`);
      } else {
        setClipNotice('Video clip was too short to save.');
      }
      setTimeout(() => setClipNotice(null), 4000);
    },
  });

  useEffect(() => {
    if (!pendingRun) return;
    if (pendingRun.exerciseId) onExercise(pendingRun.exerciseId);
    if (pendingRun.kind === 'camera') void session.startCamera(autoCalibrate);
    else if (pendingRun.kind === 'simulated') session.startSimulation(false);
    else if (pendingRun.kind === 'clip' && pendingRun.clip) {
      onRehab(pendingRun.clip.rehab);
      session.startClip(pendingRun.clip);
    } else if (pendingRun.kind === 'video' && pendingRun.videoSource) {
      void session.startVideoFile(pendingRun.videoSource, false, pendingRun.note);
    }
    onPendingRunConsumed();
  }, [pendingRun, onExercise, onRehab, session, onPendingRunConsumed, autoCalibrate]);

  useEffect(() => {
    if (acc.current.userId !== profile.id) {
      flushSession();
      acc.current.userId = profile.id;
    }
  }, [profile.id, flushSession]);

  useEffect(() => {
    const onHide = () => flushSession();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      flushSession();
    };
  }, [flushSession]);

  const { snapshot } = session;
  const loading = session.starting || snapshot.status === 'starting';

  // Choreographed Moment #2: Calibration lock-in sweep
  useEffect(() => {
    if (snapshot.status !== 'calibrating' || !calPanelRef.current) return;
    let revert: (() => void) | undefined;
    void runCalibrationLockReveal(calPanelRef.current, motionTier).then((fn) => {
      revert = fn;
    });
    return () => revert?.();
  }, [snapshot.status, motionTier]);

  const handleExerciseSwitch = (nextId: ExerciseId) => {
    if (nextId === exercise) return;
    flushSession();
    acc.current.exercise = nextId;
    onExercise(nextId);
  };

  const handleStop = () => {
    if (snapshot.mode === 'camera' || snapshot.mode === 'video') {
      const clip = session.exportClip(`${profile.name} · ${meta.short}`);
      if (clip && clip.frames.length >= 15) onSaveClip(clip);
    }
    const saved = flushSession();
    session.stop();
    if (saved) onSessionComplete(saved);
  };

  const handleSaveClip = () => {
    const clip = session.exportClip(`${profile.name} · ${meta.short}`);
    if (!clip || !clip.frames.length) {
      setClipNotice('No tracked frames yet.');
      setTimeout(() => setClipNotice(null), 2200);
      return;
    }
    onSaveClip(clip);
    setClipNotice(`Saved ${plural(clip.frames.length, 'frame')} to Lab.`);
    setTimeout(() => setClipNotice(null), 2600);
  };

  const activeSession =
    snapshot.status === 'ready' || snapshot.status === 'calibrating' || snapshot.status === 'analyzing';
  const displayReps = Math.max(snapshot.reps, acc.current.reps);
  const rows = useMemo(() => metricRows(exercise, snapshot.metrics), [exercise, snapshot.metrics]);

  return (
    <section className={`workout-stage ${activeSession ? 'is-active' : ''}`}>
      <video
        ref={session.videoRef}
        className={`workout-video ${mirror && snapshot.mode === 'camera' ? 'is-mirrored' : ''} ${(snapshot.mode === 'camera' || snapshot.mode === 'video') && activeSession ? 'is-visible' : ''}`}
        playsInline
        autoPlay
        muted
      />
      <canvas ref={session.canvasRef} className="workout-canvas" aria-hidden="true" />

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {snapshot.cue
          ? snapshot.cue.cue
          : snapshot.reps > 0
            ? `Rep ${snapshot.reps} recorded`
            : ''}
      </div>

      <div className="workout-hud">
        {activeSession ? (
          <>
            <div className="hud-top-bar">
              <div className="hud-exercise-strip" role="group" aria-label="Exercise">
                {EXERCISES.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={item.id === exercise}
                    className={`btn-outline ${item.id === exercise ? 'is-active' : ''}`}
                    onClick={() => handleExerciseSwitch(item.id)}
                  >
                    <span className="numeral ash">{String(i + 1).padStart(2, '0')}</span>
                    <span>{item.short}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn-outline ${rehab ? 'is-active' : ''}`}
                  aria-pressed={rehab}
                  onClick={() => onRehab(!rehab)}
                >
                  {rehab && <MarkTick size={14} />}
                  Safe ROM
                </button>
              </div>

              <div className="u-grid u-gap-2 u-justify-items-end">
                <button
                  type="button"
                  className="btn-outline numeral"
                  onClick={() => setTelemetryOpen((v) => !v)}
                  aria-expanded={telemetryOpen}
                >
                  {snapshot.telemetry.poseFps} FPS · {snapshot.telemetry.landmarks}/33 ·{' '}
                  {Math.round(snapshot.telemetry.confidence * 100)}%
                </button>
                {telemetryOpen && (
                  <div className="hud-metrics-rail numeral u-fs-078rem">
                    <div className="hud-metric-line">
                      <span className="ash">Latency</span>
                      <span>{snapshot.telemetry.latencyMs.toFixed(1)} ms</span>
                    </div>
                    <div className="hud-metric-line">
                      <span className="ash">Dropped</span>
                      <span>{snapshot.telemetry.droppedFrames}</span>
                    </div>
                    <div className="hud-metric-line">
                      <span className="ash">Delegate</span>
                      <span>{snapshot.telemetry.delegate}</span>
                    </div>
                    <div className="hud-metric-line">
                      <span className="ash">Model</span>
                      <span>{snapshot.telemetry.model}</span>
                    </div>
                    <div className="hud-metric-line">
                      <span className="ash">Tier</span>
                      <span>{snapshot.telemetry.tier}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="hud-stage-spacer" aria-hidden="true" />

            {snapshot.warnings.length > 0 && (
              <div className="u-grid u-gap-2 u-max-w-440px">
                {snapshot.warnings.map((w) => (
                  <div key={w.code} className="alert-strip">
                    <span>
                      <strong>{w.title}:</strong> {w.message}
                    </span>
                    {w.code === 'WEBGL_UNAVAILABLE' && modelQuality === 'full' && (
                      <button type="button" className="btn-secondary" onClick={() => onModelQuality('lite')}>
                        Switch to Lite
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {snapshot.status === 'calibrating' ? (
              <div ref={calPanelRef} className="calibration-panel">
                <div className="u-flex u-justify-space-between u-items-center">
                  <span className="eyebrow">
                    <MarkTarget size={15} /> Calibration lock-in
                  </span>
                  <span className="numeral">{Math.round(snapshot.calibration.progress * 100)}%</span>
                </div>
                <p className="editorial u-text-lead">
                  {snapshot.calibration.message}
                </p>
                <div className="cal-bar-track">
                  <div
                    className="cal-bar-fill"
                    style={{ transform: `scaleX(${snapshot.calibration.progress})` }}
                  />
                </div>
                <div className="u-grid u-gap-6px u-text-sm">
                  <div className="u-flex u-justify-space-between">
                    <span className="ash">Head &amp; ankles visible</span>
                    <span className="numeral">
                      {snapshot.calibration.bodyVisible ? <MarkTick size={14} /> : 'Waiting'}
                    </span>
                  </div>
                  <div className="u-flex u-justify-space-between">
                    <span className="ash">Lighting contrast</span>
                    <span className="numeral">
                      {snapshot.calibration.lightingOk ? <MarkTick size={14} /> : 'Low light'}
                    </span>
                  </div>
                  <div className="u-flex u-justify-space-between">
                    <span className="ash">Single person</span>
                    <span className="numeral">
                      {snapshot.calibration.singlePerson ? <MarkTick size={14} /> : 'Multiple'}
                    </span>
                  </div>
                </div>
                <div className="u-flex u-gap-4">
                  <button type="button" className="btn-secondary" onClick={session.skipCalibration}>
                    Skip calibration
                  </button>
                  <button type="button" className="btn-secondary" onClick={handleStop}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                {snapshot.status === 'analyzing' && snapshot.videoAnalysis ? (
                  <div className="hud-cue-strip is-analysis" role="status" aria-live="polite">
                    <div className="u-w-full">
                      <div className="hud-metric-line">
                        <span>Analyzing video</span>
                        <span className="numeral">
                          {snapshot.videoAnalysis.done} / {snapshot.videoAnalysis.total} frames
                        </span>
                      </div>
                      <div className="cal-bar-track u-mt-2">
                        <div
                          className="cal-bar-fill"
                          style={{
                            transform: `scaleX(${
                              snapshot.videoAnalysis.total
                                ? snapshot.videoAnalysis.done / snapshot.videoAnalysis.total
                                : 0
                            })`,
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-secondary u-mt-2"
                        
                        onClick={handleStop}
                      >
                        Cancel analysis
                      </button>
                    </div>
                  </div>
                ) : (
                <div className={`hud-cue-strip ${snapshot.cue ? 'is-fault' : ''}`}>
                  {snapshot.cue ? (
                    <span className="u-text-signal">
                      <MarkCross size={18} />
                    </span>
                  ) : (
                    <span className="u-text-bone">
                      <MarkTick size={18} />
                    </span>
                  )}
                  <div>
                    <div className="u-fw-500">
                      {snapshot.cue ? snapshot.cue.cue : 'Alignment nominal'}
                    </div>
                    <div className={`editorial ash hud-cue-detail u-text-sm`} >
                      {snapshot.cue
                        ? snapshot.cue.message
                        : 'Maintain controlled tempo; deviations trigger immediately.'}
                    </div>
                  </div>
                </div>
                )}

                <div className="hud-mid-grid">
                  <aside className="hud-metrics-rail" aria-label="Live measurements">
                    {rows.map((row) => (
                      <div key={row.key} className="hud-metric-line">
                        <span className="ash">{row.label}</span>
                        <span className="numeral">{row.value}</span>
                      </div>
                    ))}
                    {displayReps > 0 && activeCapture && (
                      <div className="u-mt-2 u-flex u-gap-3 u-wrap">
                        <span className="numeral u-text-sm">
                          R{String(activeCapture.result.index).padStart(2, '0')} · {activeCapture.result.score.total}/100
                        </span>
                        <button type="button" className="btn-secondary" onClick={() => onInspect(activeCapture)}>
                          Replay
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => onAsk(`Explain rep ${activeCapture.result.index}`)}
                        >
                          Coach
                        </button>
                      </div>
                    )}
                  </aside>

                  <div className="hud-rep-block">
                    <span className="eyebrow">
                      {meta.short} · target <span className="numeral">{Math.round(snapshot.depthTarget)}°</span>
                    </span>
                    <div className="hud-rep-digits">
                      <OdometerDigits value={displayReps} />
                    </div>
                    <div className="numeral ash u-text-sm">
                      {snapshot.phase.toUpperCase()} / TARGET {String(meta.targetReps).padStart(2, '0')}
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="hud-dock">
              <HoldStopButton onStop={handleStop} />
              <div className="u-flex u-wrap u-gap-2">
                <button
                  type="button"
                  className={`btn-outline ${mirror ? 'is-active' : ''}`}
                  onClick={() => setMirror((v) => !v)}
                >
                  Mirror
                </button>
                <button
                  type="button"
                  className={`btn-outline ${angles ? 'is-active' : ''}`}
                  onClick={() => onAngles(!angles)}
                >
                  Angles
                </button>
                <button
                  type="button"
                  className={`btn-outline ${voice ? 'is-active' : ''}`}
                  onClick={() => setVoice((v) => !v)}
                >
                  Voice
                </button>
                <button
                  type="button"
                  className={`btn-outline ${ghostOn ? 'is-active' : ''}`}
                  disabled={!activeCapture}
                  onClick={() => setGhostOn((v) => !v)}
                >
                  Ghost
                </button>
                {snapshot.status !== 'calibrating' && (
                  <button type="button" className="btn-outline" onClick={() => session.recalibrate()}>
                    Recalibrate
                  </button>
                )}
                <button type="button" className="btn-outline" onClick={handleSaveClip}>
                  Save clip
                </button>
                <button type="button" className="btn-outline" onClick={onOpenSettings}>
                  Setup
                </button>
              </div>
              {clipNotice && <span className="numeral">{clipNotice}</span>}
            </div>
          </>
        ) : (
          <div className="plate-page u-pointer-auto u-m-auto">
            <span className="eyebrow">02 · Live measurement stage</span>
            <h1 className="display u-text-title u-mt-2">
              {meta.name}
            </h1>
            <p className="editorial measure ash u-mt-3 u-mb-5">
              Stand 2 to 3m from the lens with head and ankles visible. Calibration locks baseline angles before rep counting opens.
            </p>

            {loading && (
              <div className="alert-strip u-mb-5 u-max-w-640px" role="status">
                <span>Loading pose engine. The first run loads the on-device model.</span>
              </div>
            )}

            {snapshot.status === 'error' && snapshot.error && (
              <div className="alert-strip u-mb-5 u-max-w-640px" role="alert">
                <div>
                  <strong>
                    {snapshot.error.title} ({snapshot.error.code})
                  </strong>
                  <p className="u-mt-4px">{snapshot.error.message}</p>
                </div>
                <div className="u-flex u-gap-3">
                  <button type="button" className="btn-secondary" onClick={() => void session.startCamera(autoCalibrate)}>
                    {snapshot.error.action}
                  </button>
                  <button type="button" className="btn-secondary" onClick={onOpenTestLab}>
                    Open TestLab
                  </button>
                </div>
              </div>
            )}

            <div className="u-flex u-wrap u-gap-4 u-items-center">
              <button
                type="button"
                className="btn-primary"
                disabled={loading}
                onClick={() => void session.startCamera(autoCalibrate)}
              >
                {loading ? 'Loading pose engine…' : <RollText text="Start camera" />} <MarkArrow size={16} />
              </button>
              <button type="button" className="btn-secondary" disabled={loading} onClick={() => session.startSimulation(false)}>
                Simulated pose
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                onClick={() =>
                  void session.startVideoFile('/reference/videos/squat-demo.webm', false, 'CC-BY Squat Demo')
                }
              >
                CC-BY squat video
              </button>
              <label className="btn-secondary u-cursor-pointer">
                Analyze video (.mp4 / .webm)
                <input
                  type="file"
                  accept="video/*,.mp4,.webm,.ogv,.mov"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void session.startVideoFile(file, false, file.name);
                  }}
                />
              </label>
            </div>
          </div>
        )}

        <p className="hud-disclaimer">{DISCLAIMER}</p>
      </div>
    </section>
  );
}
