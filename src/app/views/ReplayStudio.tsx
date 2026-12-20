import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { CameraTransform, CapturedRep, FaultCode, UserProfile } from '../../sdk';
import {
  computeReplayCamera,
  GhostReplayRenderer,
  type ReplayMode,
} from '../../ui/renderers/ghostReplayRenderer';
import type { Palette } from '../../ui/renderers/skeletonRenderer';
import {
  correctFrame,
  EXERCISE_BY_ID,
  faultLabel,
  planFromCapture,
  summarizeCorrection,
} from '../../sdk';
import {
  IconArrow,
  IconChart,
  IconChevron,
  IconGhost,
  IconPause,
  IconPlay,
  IconTarget,
} from '../icons';
import { motionTransition, springDefault } from '../theme';

const METRIC_FOR_FAULT: Record<string, { key: string; mode: 'max' | 'min' }> = {
  SHALLOW_DEPTH: { key: 'knee', mode: 'min' },
  TORSO_COLLAPSE: { key: 'torso', mode: 'max' },
  KNEE_VALGUS: { key: 'valgus', mode: 'max' },
  KNEE_OVER_TOES: { key: 'overToes', mode: 'max' },
  SHOULDER_SHRUG: { key: 'shrug', mode: 'min' },
  EXCESSIVE_ELBOW_BEND: { key: 'elbow', mode: 'min' },
  ASYMMETRIC_RAISE: { key: 'asym', mode: 'max' },
  INCOMPLETE_ROM: { key: 'abduction', mode: 'max' },
  INCOMPLETE_EXTENSION: { key: 'knee', mode: 'max' },
  TOO_FAST_ECCENTRIC: { key: 'hip', mode: 'max' },
  HIP_COMPENSATION: { key: 'torso', mode: 'max' },
  ASYMMETRIC_SHIFT: { key: 'asym', mode: 'max' },
  KNEE_ASYMMETRY: { key: 'kneeAsym', mode: 'max' },
};

interface Marker {
  code: FaultCode;
  label: string;
  timeSec: number;
  index: number;
  value: number;
  target: number;
  message: string;
}

function buildMarkers(capture: CapturedRep): Marker[] {
  if (capture.frames.length < 2) return [];
  const start = capture.frames[0].t;
  const end = capture.frames[capture.frames.length - 1].t;
  const duration = Math.max(1, (end - start) / 1000);
  return capture.result.faults.map((fault) => {
    const spec = METRIC_FOR_FAULT[fault.code];
    let index = 0;
    let best = spec?.mode === 'max' ? -Infinity : Infinity;
    if (spec) {
      capture.frames.forEach((frame, i) => {
        const value = frame.angles[spec.key];
        if (!Number.isFinite(value)) return;
        if (spec.mode === 'max' ? value > best : value < best) {
          best = value;
          index = i;
        }
      });
    }
    const frame = capture.frames[index];
    const timeSec = (frame.t - start) / 1000;
    return {
      code: fault.code,
      label: faultLabel(fault.code),
      timeSec: Math.max(0, Math.min(duration, timeSec)),
      index,
      value: fault.measured,
      target: fault.target,
      message: fault.message,
    };
  });
}

function formatValue(value: number, code: FaultCode): string {
  const ratio = ['KNEE_VALGUS', 'ASYMMETRIC_SHIFT', 'SHOULDER_SHRUG', 'KNEE_OVER_TOES'].includes(code);
  if (ratio) return `${Math.round(value * 100)}%`;
  if (code === 'TOO_FAST_ECCENTRIC') return `${(value / 1000).toFixed(1)}s`;
  return `${Math.round(value)}°`;
}

const DEMOS: Array<{ fault: FaultCode | null; title: string; copy: string }> = [
  { fault: 'SHALLOW_DEPTH', title: 'Shallow depth', copy: 'Attempted squat that stops short of target depth.' },
  { fault: 'TORSO_COLLAPSE', title: 'Trunk collapse', copy: 'Forward lean beyond the clinical threshold.' },
  { fault: 'KNEE_VALGUS', title: 'Knee valgus', copy: 'Knees drifting inward through the descent.' },
  { fault: null, title: 'Clean reference', copy: 'A fault-free rep to use as a baseline.' },
];

const SPEEDS = [0.25, 0.5, 1];

interface ReplayStudioProps {
  capture: CapturedRep | null;
  captures: CapturedRep[];
  palette: Palette;
  profile: UserProfile;
  onSelect: (capture: CapturedRep) => void;
  onDemo: (fault: FaultCode | null) => void;
  onAsk: (question: string) => void;
  onPractice: () => void;
}

export function ReplayStudio({
  capture,
  captures,
  palette,
  profile,
  onSelect,
  onDemo,
  onAsk,
  onPractice,
}: ReplayStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [mode, setMode] = useState<ReplayMode>('focus');
  const [playhead, setPlayhead] = useState(0);

  const plan = useMemo(() => (capture ? planFromCapture(capture) : null), [capture]);
  const summary = useMemo(() => (plan ? summarizeCorrection(plan) : null), [plan]);
  const frames = capture?.frames ?? [];
  const markers = useMemo(() => (capture ? buildMarkers(capture) : []), [capture]);
  const duration = frames.length > 1 ? (frames[frames.length - 1].t - frames[0].t) / 1000 : 1;

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const playheadRef = useRef(0);

  useEffect(() => {
    playheadRef.current = 0;
    setPlayhead(0);
    setPlaying(true);
  }, [capture?.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !capture || !plan || frames.length < 2) return;
    const renderer = new GhostReplayRenderer(canvas);
    let raf = 0;
    let last = performance.now();
    let uiLast = 0;
    let camera: CameraTransform | null = null;
    let size = { width: 0, height: 0 };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      if (playingRef.current) {
        playheadRef.current += dt * speedRef.current;
        if (playheadRef.current > duration) playheadRef.current = 0;
        if (now - uiLast > 90) {
          uiLast = now;
          setPlayhead(playheadRef.current);
        }
      }

      const t = Math.min(duration, playheadRef.current);
      const idx = Math.max(0, Math.min(frames.length - 1, Math.round((t / duration) * (frames.length - 1))));
      const frame = frames[idx];
      const corrected = correctFrame(frame.world, frame.angles, plan).landmarks;

      const measured = renderer.resize();
      if (!camera || measured.width !== size.width || measured.height !== size.height) {
        camera = {
          ...computeReplayCamera(frames, measured.width, measured.height),
          cx: measured.width > 960 ? measured.width * 0.16 : 0,
        };
        size = measured;
      }

      const marker = markers.reduce<Marker | null>((best, m) => {
        if (Math.abs(m.timeSec - t) > 0.4) return best;
        if (!best) return m;
        return Math.abs(m.timeSec - t) < Math.abs(best.timeSec - t) ? m : best;
      }, null);

      renderer.draw({
        camera,
        recorded: frame.world,
        corrected,
        plan,
        mode: modeRef.current,
        playheadSec: t,
        peakSec: marker?.timeSec ?? 0,
        accent: palette.primary,
        faultColor: palette.fault,
        secondary: palette.secondary,
        label: marker ? `${formatValue(marker.value, marker.code)} → ${formatValue(marker.target, marker.code)}` : '',
        showArc: true,
      });
      renderer.drawTimecode(
        `${t.toFixed(2)}s / ${duration.toFixed(2)}s`,
        `${capture.exerciseId.toUpperCase()} · ${modeRef.current === 'focus' ? 'FAULT ISOLATION' : 'FULL OVERLAY'} · ${profile.name.toUpperCase()}`,
      );
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [capture, plan, frames, markers, duration, palette, profile.name]);

  const activeMarker = useMemo(() => {
    if (!markers.length) return null;
    let best = markers[0];
    let bestDelta = Infinity;
    for (const m of markers) {
      const delta = Math.abs(m.timeSec - playhead);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = m;
      }
    }
    return bestDelta < 0.6 ? best : markers[0];
  }, [markers, playhead]);

  const seek = (value: number) => {
    playheadRef.current = value;
    setPlayhead(value);
    setPlaying(false);
  };

  if (!capture || !plan || !summary) {
    return (
      <section className="view replay-view is-empty">
        <div className="replay-empty">
          <span className="eyebrow">
            <IconGhost size={15} /> Corrective motion studio
          </span>
          <h1 className="editorial-title">
            Your mistake,
            <br />
            corrected on your body.
          </h1>
          <p className="editorial-copy">
            The ghost is built from the exact femur, tibia and torso lengths captured during your rep. No generic
            stick figure — only your own proportions, re-solved into a healthier trajectory.
          </p>
          <div className="demo-grid">
            {DEMOS.map((demo) => (
              <button type="button" key={demo.title} className="demo-tile" onClick={() => onDemo(demo.fault)}>
                <span className="demo-tile-top">
                  <span className="demo-title">{demo.title}</span>
                  <IconChevron size={16} />
                </span>
                <span className="demo-copy">{demo.copy}</span>
              </button>
            ))}
          </div>
          <p className="muted small">
            Demo reps are generated by running synthetic motion through the real analyzers, so the fault detection is
            the same code path as a live set.
          </p>
        </div>
      </section>
    );
  }

  const meta = EXERCISE_BY_ID[capture.exerciseId];

  return (
    <section className="view replay-view">
      <canvas ref={canvasRef} className="replay-canvas" />
      <div className="replay-scrim" aria-hidden />

      <div className="replay-copy">
        <span className="eyebrow">
          <IconGhost size={15} /> Corrective motion studio
        </span>
        <h1 className="replay-title">{summary.title}</h1>
        <p className="replay-sub">
          {capture.label ?? faultLabel(summary.primaryFault ?? 'SHALLOW_DEPTH')} · {meta.name} · rep{' '}
          {capture.result.index}
        </p>

        <div className="correction-lines">
          {summary.lines.map((line) => (
            <div className="correction-line" key={line.label}>
              <span className="correction-label">{line.label}</span>
              <span className="correction-values mono">
                <span className="correction-from">{line.from}</span>
                <IconArrow size={14} />
                <span className="correction-to">{line.to}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="replay-stats mono">
          <span>{Math.round(capture.result.romDeg)}° ROM</span>
          <span>{(capture.result.durationMs / 1000).toFixed(1)}s</span>
          <span>{capture.result.faults.length} faults</span>
          <span>{frames.length} frames</span>
        </div>

        <div className="segmented" role="group" aria-label="Replay mode">
          <button
            type="button"
            className={mode === 'focus' ? 'is-active' : ''}
            onClick={() => setMode('focus')}
          >
            Fault isolation
          </button>
          <button type="button" className={mode === 'full' ? 'is-active' : ''} onClick={() => setMode('full')}>
            Full overlay
          </button>
        </div>

        <div className="replay-actions">
          <button
            type="button"
            className="btn btn-tonal small-btn"
            onClick={() =>
              onAsk(
                `My ${meta.name.toLowerCase()} had ${capture.result.faults.map((f) => f.code.replace(/_/g, ' ').toLowerCase()).join(', ') || 'no faults'}. How do I fix it?`,
              )
            }
          >
            <IconChart size={16} /> Ask physio about this rep
          </button>
          <button type="button" className="btn btn-ghost small-btn" onClick={onPractice}>
            <IconTarget size={16} /> Mirror practice live
          </button>
        </div>

        {markers.length > 0 && (
          <div className="marker-list">
            {markers.map((m) => (
              <button
                type="button"
                key={m.code}
                className={`marker-chip ${activeMarker?.code === m.code ? 'is-active' : ''}`}
                onClick={() => seek(m.timeSec)}
              >
                <span className="marker-dot" style={{ background: palette.fault }} />
                <span>{m.label}</span>
                <span className="mono">{m.timeSec.toFixed(2)}s</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <aside className="replay-captures">
        <span className="rail-title">Captured reps</span>
        {captures.length === 0 && <p className="muted tiny">No live captures yet. Try a demo below.</p>}
        {captures.slice(0, 5).map((item) => (
          <button
            type="button"
            key={item.id}
            className={`capture-row ${item.id === capture.id ? 'is-active' : ''}`}
            onClick={() => onSelect(item)}
          >
            <span className="mono">R{String(item.result.index).padStart(2, '0')}</span>
            <span>{item.result.good ? 'Clean' : item.label ?? faultLabel(item.result.faults[0].code)}</span>
            <span className="mono muted">{Math.round(item.result.romDeg)}°</span>
          </button>
        ))}
        <span className="rail-title spaced">Demo faults</span>
        {DEMOS.slice(0, 3).map((demo) => (
          <button type="button" key={demo.title} className="capture-row ghost-row" onClick={() => onDemo(demo.fault)}>
            <span>{demo.title}</span>
          </button>
        ))}
      </aside>

      {activeMarker && (
        <motion.div
          key={`${activeMarker.code}-${Math.round(playhead * 4)}`}
          className="replay-callout"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={motionTransition(springDefault)}
        >
          <span className="callout-pulse" style={{ background: palette.fault }} />
          <span className="callout-title mono">
            {activeMarker.timeSec.toFixed(2)}s — {activeMarker.label}
          </span>
          <span className="callout-body">
            {formatValue(activeMarker.value, activeMarker.code)} against a target of{' '}
            {formatValue(activeMarker.target, activeMarker.code)}. {activeMarker.message}
          </span>
        </motion.div>
      )}

      <div className="transport">
        <button
          type="button"
          className="transport-play"
          onClick={() => {
            if (!playing && playhead >= duration - 0.02) {
              playheadRef.current = 0;
              setPlayhead(0);
            }
            setPlaying((p) => !p);
          }}
          aria-label={playing ? 'Pause replay' : 'Play replay'}
        >
          {playing ? <IconPause size={20} /> : <IconPlay size={20} />}
        </button>

        <div className="timeline">
          <input
            type="range"
            min={0}
            max={duration}
            step={0.01}
            value={playhead}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Replay position"
          />
          <div className="timeline-markers" aria-hidden>
            {markers.map((m) => (
              <span
                key={m.code}
                className="timeline-marker"
                style={{ left: `${(m.timeSec / duration) * 100}%`, background: palette.fault }}
              />
            ))}
          </div>
        </div>

        <span className="transport-time mono">
          {playhead.toFixed(2)} / {duration.toFixed(2)}
        </span>

        <div className="speed-pills">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              className={speed === s ? 'is-active' : ''}
              onClick={() => setSpeed(s)}
            >
              {s.toFixed(2)}x
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
