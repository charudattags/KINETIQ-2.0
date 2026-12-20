import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  EXERCISE_BY_ID,
  EXERCISES,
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
} from '../../sdk';
import type { Palette, SkeletonStyle } from '../../ui/renderers/skeletonRenderer';
import { useLiveSession } from '../hooks/useLiveSession';
import { CueBanner, MetricsRail, RepCounter, TelemetryPill } from '../components/Hud';
import {
  IconAlert,
  IconArrow,
  IconCamera,
  IconCheck,
  IconClose,
  IconDownload,
  IconGhost,
  IconLayers,
  IconMirror,
  IconRotate,
  IconSettings,
  IconSparkle,
  IconTarget,
  IconVolume,
  IconVolumeOff,
} from '../icons';
import { motionTransition, springDefault } from '../theme';

export interface LiveSummary {
  reps: number;
  goodReps: number;
  avgRom: number;
  dominantFault: FaultCode | null;
  exerciseId: ExerciseId;
  lastRep: RepResult | null;
}

export interface PendingVideoSource {
  source: File | string;
  exerciseId?: ExerciseId;
  note?: string;
}

interface LiveStudioProps {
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
  pendingClip: LandmarkClip | null;
  onPendingClipConsumed: () => void;
  pendingVideo: PendingVideoSource | null;
  onPendingVideoConsumed: () => void;
  angles: boolean;
  skeletonStyle: SkeletonStyle;
  modelQuality: 'full' | 'lite';
  motionTier: MotionTier;
  bestHistoricalScore: number;
  forceGhost: number;
  onAngles: (value: boolean) => void;
  onStyle: (style: SkeletonStyle) => void;
  onModelQuality: (quality: 'full' | 'lite') => void;
  onTierChange: (tier: MotionTier) => void;
}

function metricRows(exercise: ExerciseId, metrics: Metrics): Array<{ key: string; label: string; value: string }> {
  const deg = (v: number | undefined) => (Number.isFinite(v) ? `${Math.round(v as number)}°` : '—');
  const pct = (v: number | undefined) => (Number.isFinite(v) ? `${Math.round((v as number) * 100)}%` : '—');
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

function emptyAcc(exercise: ExerciseId, userId: string) {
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
    startedAt: Date.now(),
    source: 'live' as 'live' | 'clip',
    repSummaries: [] as StoredRepSummary[],
  };
}

export function LiveStudio({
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
  pendingClip,
  onPendingClipConsumed,
  pendingVideo,
  onPendingVideoConsumed,
  angles,
  skeletonStyle: style,
  modelQuality,
  motionTier,
  bestHistoricalScore,
  forceGhost,
  onAngles,
  onStyle,
  onModelQuality,
  onTierChange,
}: LiveStudioProps) {
  const [mirror, setMirror] = useState(true);
  const [voice, setVoice] = useState(true);
  const [ghostOn, setGhostOn] = useState(false);
  const [showFraming, setShowFraming] = useState(true);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [clipSavedMsg, setClipSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (forceGhost > 0 && activeCapture) setGhostOn(true);
  }, [forceGhost, activeCapture]);

  const meta = EXERCISE_BY_ID[exercise];

  const acc = useRef(emptyAcc(exercise, profile.id));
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
      reps: a.repSummaries,
    };
    acc.current = emptyAcc(a.exercise, a.userId);
    void saveRef.current(record);
    return record;
  }, []);

  const handleCapture = (capture: CapturedRep) => {
    const a = acc.current;
    if (a.reps === 0) {
      a.startedAt = Date.now();
      a.exercise = capture.exerciseId;
      a.userId = profile.id;
      a.source = capture.source === 'recorded' ? 'clip' : 'live';
    }
    a.reps += 1;
    if (capture.result.good) a.good += 1;
    a.romSum += capture.result.romDeg;
    a.scoreSum += capture.result.score.total;
    a.bestScore = Math.max(a.bestScore, capture.result.score.total);
    a.faultCount += capture.result.faults.length;
    for (const fault of capture.result.faults) {
      a.byCode[fault.code] = (a.byCode[fault.code] ?? 0) + 1;
    }
    a.repSummaries.push({
      index: capture.result.index,
      good: capture.result.good,
      romDeg: capture.result.romDeg,
      depthDeg: capture.result.depthDeg,
      durationMs: capture.result.durationMs,
      score: capture.result.score,
      faults: capture.result.faults.map((f) => f.code),
      strip: capture.strip,
    });
    onCapture(capture);
    summaryRef.current({
      reps: a.reps,
      goodReps: a.good,
      avgRom: a.romSum / a.reps,
      dominantFault: topFault(a.byCode),
      exerciseId: a.exercise,
      lastRep: capture.result,
    });
  };

  const session = useLiveSession({
    exercise,
    rehab,
    mirror,
    style,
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
      if (clip.frames.length > 0) {
        onSaveClip(clip);
        setClipSavedMsg(`Video complete — saved ${clip.frames.length} landmark frames to TestLab`);
        setTimeout(() => setClipSavedMsg(null), 4000);
      }
    },
  });

  // Start pending clip playback from TestLab if requested
  useEffect(() => {
    if (!pendingClip) return;
    onExercise(pendingClip.exerciseId);
    onRehab(pendingClip.rehab);
    session.startClip(pendingClip);
    onPendingClipConsumed();
  }, [pendingClip, onExercise, onRehab, session, onPendingClipConsumed]);

  // Start pending video file analysis from TestLab if requested
  useEffect(() => {
    if (!pendingVideo) return;
    if (pendingVideo.exerciseId) onExercise(pendingVideo.exerciseId);
    void session.startVideoFile(pendingVideo.source, false, pendingVideo.note);
    onPendingVideoConsumed();
  }, [pendingVideo, onExercise, session, onPendingVideoConsumed]);

  // Flush active session before switching profiles
  useEffect(() => {
    if (acc.current.userId !== profile.id) {
      flushSession();
      acc.current.userId = profile.id;
    }
  }, [profile.id, flushSession]);

  // Flush active session on unmount or pagehide
  useEffect(() => {
    const onHide = () => {
      flushSession();
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      flushSession();
    };
  }, [flushSession]);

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
      setClipSavedMsg('No tracked frames yet.');
      setTimeout(() => setClipSavedMsg(null), 2200);
      return;
    }
    onSaveClip(clip);
    setClipSavedMsg(`Saved ${clip.frames.length} frames to TestLab`);
    setTimeout(() => setClipSavedMsg(null), 2800);
  };

  const { snapshot } = session;
  const activeSession = snapshot.status === 'ready' || snapshot.status === 'calibrating';
  const rows = useMemo(() => metricRows(exercise, snapshot.metrics), [exercise, snapshot.metrics]);
  const hasGhost = Boolean(activeCapture);

  return (
    <section className={`view live-view ${activeSession ? 'is-session' : ''}`}>
      <div className="stage">
        <video
          ref={session.videoRef}
          className={`stage-video ${mirror && snapshot.mode === 'camera' ? 'is-mirrored' : ''} ${(snapshot.mode === 'camera' || snapshot.mode === 'video') && activeSession ? 'is-live' : ''}`}
          playsInline
          autoPlay
          muted
        />
        <div
          className={`stage-synthetic ${activeSession && snapshot.mode !== 'camera' && snapshot.mode !== 'video' ? 'is-on' : ''}`}
          aria-hidden
        />
        <canvas ref={session.canvasRef} className="stage-canvas" />
        <div className="stage-scrim" aria-hidden />

        <div className="hud">
          {activeSession && (
            <>
              <div className="hud-top-left">
                <div className="exercise-select" role="tablist" aria-label="Exercise">
                  {EXERCISES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={item.id === exercise}
                      className={`exercise-pill ${item.id === exercise ? 'is-active' : ''}`}
                      onClick={() => handleExerciseSwitch(item.id)}
                    >
                      {item.id === exercise && (
                        <motion.span
                          layoutId="exercise-indicator"
                          className="exercise-indicator"
                          transition={motionTransition(springDefault)}
                        />
                      )}
                      <span className="exercise-label">{item.short}</span>
                    </button>
                  ))}
                </div>
                <div className="exercise-sub">
                  <button
                    type="button"
                    className={`rehab-pill ${rehab ? 'is-on' : ''}`}
                    onClick={() => onRehab(!rehab)}
                    aria-pressed={rehab}
                  >
                    <span className="rehab-dot" />
                    Post-op safe ROM
                  </button>
                  <span>
                    {meta.name} · target {meta.targetReps} reps
                  </span>
                </div>
              </div>

              <div className="hud-top-right">
                <TelemetryPill
                  telemetry={snapshot.telemetry}
                  simulated={snapshot.mode === 'simulated'}
                  open={telemetryOpen}
                  onToggle={() => setTelemetryOpen((v) => !v)}
                />
              </div>

              {snapshot.warnings.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(var(--topbar-h) + 56px)',
                    right: 20,
                    zIndex: 12,
                    display: 'grid',
                    gap: 6,
                    maxWidth: 320,
                  }}
                >
                  {snapshot.warnings.map((w) => (
                    <div key={w.code} className="inline-alert" style={{ padding: '8px 12px', fontSize: '0.78rem' }}>
                      <IconAlert size={15} />
                      <span>
                        <strong>{w.title}:</strong> {w.message}
                      </span>
                      {w.code === 'WEBGL_UNAVAILABLE' && modelQuality === 'full' && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => onModelQuality('lite')}
                        >
                          Switch to Lite
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {snapshot.status === 'calibrating' ? (
                <div
                  className="intro-panel"
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: 108,
                    transform: 'translateX(-50%)',
                    zIndex: 14,
                    width: 'min(480px, calc(100% - 32px))',
                    padding: 20,
                  }}
                >
                  <span className="eyebrow">
                    <IconTarget size={15} /> Calibration lock-in ({Math.round(snapshot.calibration.progress * 100)}%)
                  </span>
                  <p className="small" style={{ marginTop: 8 }}>
                    {snapshot.calibration.message}
                  </p>
                  <div
                    style={{
                      height: 6,
                      borderRadius: 99,
                      background: 'rgba(255,255,255,0.1)',
                      overflow: 'hidden',
                      margin: '10px 0 12px',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.round(snapshot.calibration.progress * 100)}%`,
                        background: palette.primary,
                        transition: 'width 120ms linear',
                      }}
                    />
                  </div>
                  <div className="intro-steps" style={{ marginBottom: 12 }}>
                    <div className="intro-step">
                      <IconCheck size={14} />
                      <span>Body framed: {snapshot.calibration.bodyVisible ? 'OK' : 'Waiting'}</span>
                    </div>
                    <div className="intro-step">
                      <IconCheck size={14} />
                      <span>Lighting: {snapshot.calibration.lightingOk ? 'OK' : 'Too dark'}</span>
                    </div>
                    <div className="intro-step">
                      <IconCheck size={14} />
                      <span>Single person: {snapshot.calibration.singlePerson ? 'OK' : 'Multiple'}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-tonal small-btn" onClick={session.skipCalibration}>
                      Skip calibration
                    </button>
                    <button type="button" className="btn btn-ghost small-btn" onClick={handleStop}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <CueBanner cue={snapshot.cue} />

                  <div className="hud-rep">
                    <RepCounter
                      reps={snapshot.reps}
                      target={meta.targetReps}
                      phase={snapshot.phase}
                      progress={snapshot.repProgress}
                      depthTarget={snapshot.depthTarget || snapshot.metrics.depthTarget || 105}
                      exerciseLabel={meta.name}
                    />
                  </div>

                  <MetricsRail rows={rows} foot={`${meta.short} · ${rehab ? 'rehab protocol' : 'standard protocol'}`} />

                  {snapshot.reps > 0 && activeCapture && (
                    <div className="rep-capture">
                      <div className="rep-capture-main">
                        <span className="rep-capture-index mono">
                          REP {String(activeCapture.result.index).padStart(2, '0')} · {activeCapture.result.score.total}pts
                        </span>
                        <span className="rep-capture-state">
                          {activeCapture.result.good
                            ? 'Clean rep'
                            : `${activeCapture.result.faults.length} fault${activeCapture.result.faults.length === 1 ? '' : 's'}`}
                        </span>
                      </div>
                      <button type="button" className="link-btn" onClick={() => onInspect(activeCapture)}>
                        Inspect <IconArrow size={13} />
                      </button>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => onAsk(`Explain rep ${activeCapture.result.index}`)}
                      >
                        Ask physio
                      </button>
                    </div>
                  )}
                </>
              )}

              <div className="dock">
                <button
                  type="button"
                  className="dock-primary is-stop"
                  onClick={handleStop}
                  aria-label="End session and view summary"
                  title="End session"
                >
                  <IconClose size={20} />
                </button>
                <span className="dock-divider" />
                <div className="dock-group">
                  <button
                    type="button"
                    className={`dock-btn ${mirror ? 'is-active' : ''}`}
                    onClick={() => setMirror((v) => !v)}
                  >
                    <IconMirror size={17} />
                    <span className="dock-btn-label">Mirror</span>
                  </button>
                  <button
                    type="button"
                    className="dock-btn"
                    onClick={() => onStyle(style === 'clinical' ? 'precision' : style === 'precision' ? 'minimal' : 'clinical')}
                  >
                    <IconLayers size={17} />
                    <span className="dock-btn-label">{style}</span>
                  </button>
                  <button
                    type="button"
                    className={`dock-btn ${angles ? 'is-active' : ''}`}
                    onClick={() => onAngles(!angles)}
                  >
                    <IconTarget size={17} />
                    <span className="dock-btn-label">Angles</span>
                  </button>
                  <button
                    type="button"
                    className={`dock-btn ${voice ? 'is-active' : ''}`}
                    onClick={() => setVoice((v) => !v)}
                  >
                    {voice ? <IconVolume size={17} /> : <IconVolumeOff size={17} />}
                    <span className="dock-btn-label">Voice</span>
                  </button>
                  <button
                    type="button"
                    className={`dock-btn ${ghostOn ? 'is-active' : ''}`}
                    onClick={() => setGhostOn((v) => !v)}
                    disabled={!hasGhost}
                  >
                    <IconGhost size={17} />
                    <span className="dock-btn-label">Ghost</span>
                  </button>
                  <button type="button" className="dock-btn" onClick={handleSaveClip} title="Save recorded clip to TestLab">
                    <IconDownload size={17} />
                    <span className="dock-btn-label">Save clip</span>
                  </button>
                  <button type="button" className="dock-btn" onClick={onOpenSettings}>
                    <IconSettings size={17} />
                    <span className="dock-btn-label">Setup</span>
                  </button>
                </div>
              </div>

              {clipSavedMsg && (
                <div className="framing-hint" style={{ bottom: 100 }}>
                  <IconCheck size={15} />
                  <span>{clipSavedMsg}</span>
                </div>
              )}

              {snapshot.status === 'ready' && showFraming && snapshot.framing !== 'ok' && (
                <motion.button
                  type="button"
                  className="framing-hint"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => setShowFraming(false)}
                >
                  <IconTarget size={16} />
                  <span>
                    {snapshot.framing === 'no-pose'
                      ? 'Step into frame so your head and ankles are visible'
                      : 'Step back until your head and both ankles are in frame'}
                  </span>
                  <IconClose size={14} />
                </motion.button>
              )}
            </>
          )}
        </div>

        {!activeSession && (
          <motion.div
            className="intro-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={motionTransition(springDefault)}
          >
            <motion.div
              className="intro-panel"
              initial={{ y: 28, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              transition={motionTransition(springDefault)}
            >
              <span className="eyebrow">
                <span className="live-dot" /> Live assessment studio
              </span>
              <h1 className="intro-title">
                Your body is
                <br />
                the input.
              </h1>
              <p className="intro-copy">
                On-device pose estimation tracks 33 landmarks at 30+ fps. Select an exercise, lock your standing baseline, and record scored reps with live coaching cues.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }} role="tablist" aria-label="Choose exercise">
                {EXERCISES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={item.id === exercise}
                    className={`btn small-btn ${item.id === exercise ? 'btn-primary' : 'btn-tonal'}`}
                    onClick={() => handleExerciseSwitch(item.id)}
                  >
                    {item.short}
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn small-btn ${rehab ? 'btn-primary' : 'btn-ghost'}`}
                  aria-pressed={rehab}
                  onClick={() => onRehab(!rehab)}
                >
                  Post-op safe ROM
                </button>
              </div>

              {snapshot.status === 'error' && snapshot.error && (
                <div className="inline-alert" style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <IconCamera size={18} />
                    <strong>
                      {snapshot.error.title} ({snapshot.error.code})
                    </strong>
                  </div>
                  <span>{snapshot.error.message}</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-tonal small-btn"
                      onClick={() => void session.startCamera(true)}
                    >
                      {snapshot.error.action}
                    </button>
                    <button type="button" className="btn btn-ghost small-btn" onClick={onOpenTestLab}>
                      Open TestLab
                    </button>
                  </div>
                </div>
              )}

              <div className="intro-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void session.startCamera(true)}
                  disabled={session.starting}
                >
                  {session.starting ? <span className="spinner dark" /> : <IconCamera size={19} />}
                  {session.starting ? 'Loading model' : 'Start camera'}
                </button>
                <button type="button" className="btn btn-tonal" onClick={() => session.startSimulation(false)}>
                  <IconSparkle size={18} /> Simulated pose demo
                </button>
                <label className="btn btn-tonal" style={{ cursor: 'pointer' }}>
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
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    handleExerciseSwitch('squat');
                    void session.startVideoFile('/reference/videos/squat-demo.webm', false, 'CC-BY Squat Demo');
                  }}
                >
                  Run CC-BY squat video
                </button>
              </div>

              <div className="intro-steps">
                <div className="intro-step">
                  <IconCheck size={15} />
                  <span>Stand 2–3 m back</span>
                </div>
                <div className="intro-step">
                  <IconCheck size={15} />
                  <span>Head and ankles visible</span>
                </div>
                <div className="intro-step">
                  <IconCheck size={15} />
                  <span>Good even light</span>
                </div>
              </div>
              <p className="intro-note">
                All processing stays on-device. Video and pose frames never leave this browser.
              </p>
            </motion.div>
          </motion.div>
        )}

        {session.starting && activeSession && (
          <div className="model-loader">
            <IconRotate size={16} /> Loading pose model
          </div>
        )}
      </div>
    </section>
  );
}
