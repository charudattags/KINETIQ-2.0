import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initialSnapshot,
  KinetiqSession,
  type CapturedRep,
  type ExerciseId,
  type LandmarkClip,
  type LiveSnapshot,
  type MotionTier,
} from '../../sdk';
import { SkeletonRenderer, type Palette, type SkeletonStyle } from '../../ui/renderers/skeletonRenderer';

export interface LiveSessionOptions {
  exercise: ExerciseId;
  rehab: boolean;
  mirror: boolean;
  style: SkeletonStyle;
  palette: Palette;
  voice: boolean;
  ghost: CapturedRep | null;
  showAngles: boolean;
  modelQuality: 'full' | 'lite';
  motionTier: MotionTier;
  bestHistoricalScore?: number;
  onCapture: (capture: CapturedRep) => void;
  onTierChange?: (tier: MotionTier) => void;
  onVideoEnded?: (clip: LandmarkClip) => void;
}

export function useLiveSession(opts: LiveSessionOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<KinetiqSession | null>(null);
  const rendererRef = useRef<SkeletonRenderer | null>(null);
  const renderRafRef = useRef(0);

  const [snapshot, setSnapshot] = useState<LiveSnapshot>(() =>
    initialSnapshot(opts.exercise, opts.bestHistoricalScore ?? 0),
  );
  const [starting, setStarting] = useState(false);

  const optsRef = useRef(opts);
  optsRef.current = opts;
  const captureRef = useRef(opts.onCapture);
  captureRef.current = opts.onCapture;
  const tierRef = useRef(opts.onTierChange);
  tierRef.current = opts.onTierChange;
  const videoEndedRef = useRef(opts.onVideoEnded);
  videoEndedRef.current = opts.onVideoEnded;

  const ensure = useCallback((): KinetiqSession | null => {
    if (!videoRef.current || !canvasRef.current) return null;
    if (!rendererRef.current) {
      rendererRef.current = new SkeletonRenderer(canvasRef.current);
    }
    if (sessionRef.current) return sessionRef.current;

    const session = new KinetiqSession({
      video: videoRef.current,
      exercise: optsRef.current.exercise,
      bestHistoricalScore: optsRef.current.bestHistoricalScore,
    });
    session.setVoice(optsRef.current.voice);
    session.setRehab(optsRef.current.rehab);
    session.setGhost(optsRef.current.ghost);
    session.setMotionTier(optsRef.current.motionTier, false);
    void session.setModelQuality(optsRef.current.modelQuality);

    session.events.on('snapshot', setSnapshot);
    session.events.on('rep', (capture) => captureRef.current(capture));
    session.events.on('tier', (tier) => tierRef.current?.(tier));
    session.events.on('videoEnded', (clip) => videoEndedRef.current?.(clip));

    sessionRef.current = session;
    return session;
  }, []);

  // Independent Render/UI Loop (separate from SDK Pose Loop)
  useEffect(() => {
    let active = true;
    const drawLoop = () => {
      if (!active) return;
      renderRafRef.current = requestAnimationFrame(drawLoop);
      const session = sessionRef.current;
      const renderer = rendererRef.current;
      if (!session || !renderer) return;
      const snap = session.getSnapshot();
      if (snap.status !== 'calibrating' && snap.status !== 'ready' && snap.status !== 'analyzing') {
        renderer.clear();
        return;
      }
      const state = session.getRenderState();
      // Only mirror live webcam feed, never external video files or recorded clips
      const effectiveMirror = snap.mode === 'camera' ? optsRef.current.mirror : false;
      const videoEl = videoRef.current;
      const fit =
        videoEl && typeof getComputedStyle === 'function' && getComputedStyle(videoEl).objectFit === 'contain'
          ? 'contain'
          : 'cover';
      const onVideo = snap.mode === 'camera' || snap.mode === 'video';
      renderer.draw(state.frame, {
        mirror: effectiveMirror,
        style: optsRef.current.style,
        palette: optsRef.current.palette,
        metrics: state.metrics,
        focus: state.focus,
        faults: state.faults,
        faultJoints: state.faultJoints,
        videoWidth: state.videoWidth,
        videoHeight: state.videoHeight,
        fit,
        onVideo,
        calibrating: snap.status === 'calibrating',
        showAngles: optsRef.current.showAngles,
        ghost: state.ghost,
        chrono: state.chrono,
        tier: state.tier,
      });
    };
    renderRafRef.current = requestAnimationFrame(drawLoop);
    return () => {
      active = false;
      if (renderRafRef.current) cancelAnimationFrame(renderRafRef.current);
      renderRafRef.current = 0;
    };
  }, []);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.setExercise(opts.exercise);
    session.setRehab(opts.rehab);
    session.setVoice(opts.voice);
    session.setGhost(opts.ghost);
    session.setMotionTier(opts.motionTier, false);
    void session.setModelQuality(opts.modelQuality);
  }, [
    opts.exercise,
    opts.rehab,
    opts.voice,
    opts.ghost,
    opts.modelQuality,
    opts.motionTier,
  ]);

  useEffect(
    () => () => {
      sessionRef.current?.dispose();
      sessionRef.current = null;
      rendererRef.current?.clear();
      rendererRef.current = null;
    },
    [],
  );

  const startCamera = useCallback(
    async (calibrate = true) => {
      const session = ensure();
      if (!session) return;
      setStarting(true);
      await session.startCamera({ calibrate });
      setStarting(false);
    },
    [ensure],
  );

  const startVideoFile = useCallback(
    async (source: File | string, loop = false, note?: string) => {
      const session = ensure();
      if (!session) return;
      setStarting(true);
      await session.startVideoFile(source, { loop, note });
      setStarting(false);
    },
    [ensure],
  );

  const startSimulation = useCallback(
    (calibrate = false) => {
      const session = ensure();
      session?.startSimulation({ calibrate });
    },
    [ensure],
  );

  const startClip = useCallback(
    (clip: LandmarkClip) => {
      const session = ensure();
      session?.startClipPlayback(clip);
    },
    [ensure],
  );

  const skipCalibration = useCallback(() => {
    sessionRef.current?.skipCalibration();
  }, []);

  const recalibrate = useCallback(() => {
    sessionRef.current?.recalibrate();
  }, []);

  const exportClip = useCallback((note?: string): LandmarkClip | null => {
    return sessionRef.current?.exportClip(note) ?? null;
  }, []);

  const stop = useCallback(() => {
    sessionRef.current?.stop();
    rendererRef.current?.clear();
  }, []);

  return {
    videoRef,
    canvasRef,
    snapshot,
    starting,
    startCamera,
    startVideoFile,
    startSimulation,
    startClip,
    skipCalibration,
    recalibrate,
    exportClip,
    stop,
  };
}
