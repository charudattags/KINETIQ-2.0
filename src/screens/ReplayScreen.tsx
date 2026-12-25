import { useEffect, useMemo, useRef, useState } from 'react';
import {
  correctFrame,
  EXERCISE_BY_ID,
  faultLabel,
  lerp,
  planFromCapture,
  summarizeCorrection,
  type CameraTransform,
  type CapturedRep,
  type FaultCode,
  type RecordedFrame,
  type UserProfile,
} from '../sdk';
import { computeReplayCamera, GhostReplayRenderer, type ReplayMode } from '../ui/renderers/ghostReplayRenderer';
import type { Palette } from '../ui/renderers/skeletonRenderer';
import { MarkArrow, MarkCross } from '../ui/components/Marks';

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

function interpolateFrame(frames: RecordedFrame[], normT: number): RecordedFrame {
  if (frames.length === 1) return frames[0];
  const fIdx = Math.max(0, Math.min(frames.length - 1, normT * (frames.length - 1)));
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const alpha = fIdx - i0;
  if (i0 === i1 || alpha < 1e-3) return frames[i0];
  const a = frames[i0];
  const b = frames[i1];
  const world = a.world.map((p, idx) => {
    const q = b.world[idx] ?? p;
    return {
      x: lerp(p.x, q.x, alpha),
      y: lerp(p.y, q.y, alpha),
      z: lerp(p.z, q.z, alpha),
      visibility: lerp(p.visibility, q.visibility, alpha),
    };
  });
  const angles: Record<string, number> = {};
  for (const k of Object.keys(a.angles)) {
    const va = a.angles[k];
    const vb = b.angles[k];
    angles[k] = Number.isFinite(va) && Number.isFinite(vb) ? lerp(va, vb, alpha) : va;
  }
  return { ...a, t: lerp(a.t, b.t, alpha), world, angles };
}

interface Marker {
  code: FaultCode;
  label: string;
  timeSec: number;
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
  { fault: 'SHALLOW_DEPTH', title: 'Shallow depth', copy: 'Squat stopping short of target depth.' },
  { fault: 'TORSO_COLLAPSE', title: 'Trunk collapse', copy: 'Forward trunk lean past clinical limit.' },
  { fault: 'KNEE_VALGUS', title: 'Knee valgus', copy: 'Inward knee collapse during descent.' },
  { fault: null, title: 'Clean reference', copy: 'Fault-free baseline repetition.' },
];

export function ReplayScreen({
  capture,
  captures,
  palette,
  profile,
  onSelect,
  onDemo,
  onAsk,
  onPractice,
}: {
  capture: CapturedRep | null;
  captures: CapturedRep[];
  palette: Palette;
  profile: UserProfile;
  onSelect: (capture: CapturedRep) => void;
  onDemo: (fault: FaultCode | null) => void;
  onAsk: (question: string) => void;
  onPractice: () => void;
}) {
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
      const frame = interpolateFrame(frames, duration > 0 ? t / duration : 0);
      const corrected = correctFrame(frame.world, frame.angles, plan).landmarks;

      const measured = renderer.resize();
      if (!camera || measured.width !== size.width || measured.height !== size.height) {
        camera = computeReplayCamera(frames, measured.width, measured.height);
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
        label: marker ? `${formatValue(marker.value, marker.code)} -> ${formatValue(marker.target, marker.code)}` : '',
        showArc: true,
      });
      renderer.drawTimecode(
        `${t.toFixed(2)}s / ${duration.toFixed(2)}s`,
        `${capture.exerciseId.toUpperCase()} / ${modeRef.current.toUpperCase()} / ${profile.name.toUpperCase()}`,
      );
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [capture, plan, frames, markers, duration, palette, profile.name]);

  const seek = (value: number) => {
    playheadRef.current = value;
    setPlayhead(value);
    setPlaying(false);
  };

  if (!capture || !plan || !summary) {
    return (
      <section className="plate-page">
        <span className="eyebrow">Corrective ghost inspection</span>
        <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-2)' }}>
          No captured plate selected
        </h1>
        <p className="measure ash" style={{ marginTop: 'var(--sp-3)', marginBottom: 'var(--sp-5)' }}>
          Complete a live repetition to inspect your joint trajectory beside a corrected reference built from your limb lengths, or load a synthetic fault demonstration below.
        </p>
        <div className="exercise-list" style={{ maxWidth: 640 }}>
          {DEMOS.map((d, i) => (
            <button key={d.title} type="button" className="exercise-row" onClick={() => onDemo(d.fault)}>
              <span className="numeral ash">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <strong style={{ display: 'block', fontWeight: 500 }}>{d.title}</strong>
                <span className="ash" style={{ fontSize: 'var(--text-sm)' }}>
                  {d.copy}
                </span>
              </span>
              <MarkArrow size={15} />
            </button>
          ))}
        </div>
      </section>
    );
  }

  const meta = EXERCISE_BY_ID[capture.exerciseId];

  return (
    <section className="plate-page">
      <div className="asymmetric-grid">
        <div>
          <span className="eyebrow">Corrective trajectory replay</span>
          <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-2)' }}>
            {summary.title}
          </h1>
          <p className="ash" style={{ marginTop: 'var(--sp-2)' }}>
            {meta.name} · Rep {capture.result.index} · ROM <span className="numeral">{Math.round(capture.result.romDeg)}°</span>
          </p>

          <div
            style={{
              marginTop: 'var(--sp-4)',
              border: '1px solid var(--rule)',
              height: 'min(52vh, 460px)',
              position: 'relative',
              backgroundColor: 'var(--ink-plate)',
            }}
          >
            <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--sp-3)',
              flexWrap: 'wrap',
              marginTop: 'var(--sp-3)',
              paddingTop: 'var(--sp-3)',
              borderTop: '1px solid var(--rule)',
            }}
          >
            <button type="button" className="btn-outline" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.01}
              value={playhead}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Replay timeline"
              style={{ flex: 1, minWidth: 160 }}
            />
            <span className="numeral ash" style={{ fontSize: 'var(--text-sm)' }}>
              {playhead.toFixed(2)}s / {duration.toFixed(2)}s
            </span>
            {[0.25, 0.5, 1].map((s) => (
              <button
                key={s}
                type="button"
                className={`btn-outline numeral ${speed === s ? 'is-active' : ''}`}
                onClick={() => setSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        <aside style={{ display: 'grid', gap: 'var(--sp-5)' }}>
          <div className="hairline-block">
            <span className="eyebrow">Display mode</span>
            <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
              <button
                type="button"
                className={`btn-outline ${mode === 'focus' ? 'is-active' : ''}`}
                onClick={() => setMode('focus')}
              >
                Fault isolation
              </button>
              <button
                type="button"
                className={`btn-outline ${mode === 'full' ? 'is-active' : ''}`}
                onClick={() => setMode('full')}
              >
                Full overlay
              </button>
            </div>
          </div>

          <div className="hairline-block">
            <span className="eyebrow">Measured delta</span>
            <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
              {summary.lines.map((line) => (
                <div key={line.label} className="hud-metric-line">
                  <span className="ash">{line.label}</span>
                  <span className="numeral">
                    {line.from} → {line.to}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {markers.length > 0 && (
            <div className="hairline-block">
              <span className="eyebrow">Fault markers</span>
              <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
                {markers.map((m) => (
                  <button
                    key={m.code}
                    type="button"
                    className="btn-outline"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => seek(m.timeSec)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MarkCross size={14} /> {m.label}
                    </span>
                    <span className="numeral">{m.timeSec.toFixed(2)}s</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="hairline-block" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)' }}>
            <button type="button" className="btn-primary" onClick={onPractice}>
              Mirror practice live <MarkArrow size={15} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                onAsk(
                  `My ${meta.name.toLowerCase()} had ${capture.result.faults.map((f) => f.code.replace(/_/g, ' ').toLowerCase()).join(', ') || 'no faults'}. How do I fix it?`,
                )
              }
            >
              Ask coach
            </button>
          </div>

          {captures.length > 0 && (
            <div className="hairline-block">
              <span className="eyebrow">Captured plates</span>
              <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
                {captures.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`btn-outline ${item.id === capture.id ? 'is-active' : ''}`}
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => onSelect(item)}
                  >
                    <span className="numeral">R{String(item.result.index).padStart(2, '0')}</span>
                    <span>{item.result.good ? 'Clean' : faultLabel(item.result.faults[0].code)}</span>
                    <span className="numeral ash">{Math.round(item.result.romDeg)}°</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
