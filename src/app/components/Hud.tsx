import { AnimatePresence, motion } from 'motion/react';
import type { LiveCue, LiveTelemetry, Phase } from '../../sdk';
import { IconAlert, IconCheck, IconChevron } from '../icons';
import { motionTransition, springDefault, springFast } from '../theme';

const pad = (n: number) => String(Math.max(0, n)).padStart(2, '0');

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'ready when you are',
  descending: 'descending',
  bottom: 'bottom position',
  ascending: 'ascending',
  complete: 'rep complete',
};

export function RepCounter({
  reps,
  target,
  phase,
  progress,
  depthTarget,
  exerciseLabel,
}: {
  reps: number;
  target: number;
  phase: Phase;
  progress: number;
  depthTarget: number;
  exerciseLabel: string;
}) {
  const pct = Math.min(100, (reps / Math.max(1, target)) * 100);
  return (
    <div className="rep-counter">
      <div className="rep-top">
        <span className="rep-kicker">Reps</span>
        <span className="rep-set">
          {pad(reps)} / {pad(target)}
        </span>
      </div>

      <div className="rep-digits-wrap">
        <motion.span
          key={`shock-${reps}`}
          className="rep-shock"
          initial={{ scale: 0.55, opacity: 0.5 }}
          animate={{ scale: 2.4, opacity: 0 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={reps}
            className="rep-number"
            initial={{ y: '0.42em', opacity: 0, filter: 'blur(10px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: '-0.36em', opacity: 0, position: 'absolute', filter: 'blur(10px)' }}
            transition={motionTransition(springFast)}
          >
            {pad(reps)}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="rep-arc" aria-hidden>
        <motion.span className="rep-arc-fill" animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
        <span className="rep-arc-ticks" />
      </div>

      <div className="rep-phase">
        <span className={`phase-dot ${phase}`} />
        {PHASE_LABEL[phase]}
        <span className="rep-sep">/</span>
        <span className="rep-target">target {Math.round(depthTarget)}°</span>
      </div>
      <div className="rep-exercise">{exerciseLabel}</div>
    </div>
  );
}

export function CueBanner({ cue }: { cue: LiveCue | null }) {
  return (
    <div className="cue-slot">
      <AnimatePresence mode="popLayout" initial={false}>
        {cue ? (
          <motion.div
            key={cue.id}
            layout
            className={`cue-banner severity-${cue.severity}`}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={motionTransition(springDefault)}
          >
            <motion.span
              layout
              className="cue-icon"
              animate={{ rotate: [0, -6, 6, 0] }}
              transition={{ duration: 0.4, ease: 'easeInOut' }}
            >
              <IconAlert size={18} />
            </motion.span>
            <motion.span layout className="cue-text">
              {cue.cue}
            </motion.span>
            <motion.span layout className="cue-detail">
              {cue.message}
            </motion.span>
          </motion.div>
        ) : (
          <motion.div
            key="calm"
            layout
            className="cue-banner calm"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={motionTransition(springDefault)}
          >
            <span className="cue-icon">
              <IconCheck size={16} />
            </span>
            <span className="cue-text">Form locked in</span>
            <span className="cue-detail">Hold the tempo. The next cue appears only when a joint drifts.</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function TelemetryPill({
  telemetry,
  simulated,
  open,
  onToggle,
}: {
  telemetry: LiveTelemetry;
  simulated: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`telemetry ${open ? 'is-open' : ''}`}
      onClick={onToggle}
      aria-expanded={open}
      aria-label="Engine telemetry"
    >
      <span className="telemetry-main mono">
        <span>{telemetry.fps} fps</span>
        <span className="telemetry-div" />
        <span>{telemetry.landmarks}/33</span>
        <span className="telemetry-div" />
        <span>{Math.round(telemetry.confidence * 100)}%</span>
        <IconChevron size={13} />
      </span>
      <AnimatePresence initial={false}>
        {open && (
          <motion.span
            className="telemetry-more mono"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={motionTransition(springFast)}
          >
            <span>
              pose fps <b>{telemetry.poseFps}</b>
            </span>
            <span>
              dropped <b>{telemetry.droppedFrames}</b>
            </span>
            <span>
              latency <b>{telemetry.latencyMs.toFixed(1)}ms</b>
            </span>
            <span>
              delegate <b>{telemetry.delegate}</b>
            </span>
            <span>
              tier <b>{telemetry.tier}</b>
            </span>
            <span>
              source <b>{simulated ? 'simulated' : telemetry.mode}</b>
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function MetricsRail({
  rows,
  foot,
}: {
  rows: Array<{ key: string; label: string; value: string }>;
  foot: string;
}) {
  return (
    <aside className="metrics-rail" aria-label="Live measurements">
      {rows.map((row) => (
        <div className="metric-row" key={row.key}>
          <span className="metric-key">{row.label}</span>
          <span className="metric-value mono">{row.value}</span>
        </div>
      ))}
      <span className="metric-foot">{foot}</span>
    </aside>
  );
}
