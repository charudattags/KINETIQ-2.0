import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 650;
const CIRCUMFERENCE = 2 * Math.PI * 9;

/**
 * Press-and-hold destructive Stop ring so sets cannot be ended accidentally mid-rep.
 * Shows an inline "Hold 0.6s" hint if tapped briefly without holding.
 */
export function HoldStopButton({
  onStop,
  label = 'Hold to stop',
}: {
  onStop: () => void;
  label?: string;
}) {
  const [progress, setProgress] = useState(0);
  const [tapHint, setTapHint] = useState(false);
  const holdingRef = useRef(false);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  const firedRef = useRef(false);

  const cancelHold = () => {
    const heldMs = performance.now() - startRef.current;
    if (holdingRef.current && !firedRef.current && heldMs > 10 && heldMs < HOLD_MS) {
      setTapHint(true);
      window.setTimeout(() => setTapHint(false), 1600);
    }
    holdingRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    setProgress(0);
  };

  const beginHold = () => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    firedRef.current = false;
    setTapHint(false);
    startRef.current = performance.now();

    const step = (now: number) => {
      if (!holdingRef.current) return;
      const frac = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(frac);
      if (frac >= 1 && !firedRef.current) {
        firedRef.current = true;
        holdingRef.current = false;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
        setProgress(0);
        onStop();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => () => {
    holdingRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  return (
    <button
      type="button"
      className="hold-stop-btn"
      onPointerDown={beginHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      aria-label={`${label} (press and hold)`}
      title="Press and hold 0.6s to end session"
    >
      <svg className="hold-stop-svg" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" className="hold-stop-track" strokeWidth="1.5" />
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          className="hold-stop-progress"
          strokeWidth="2"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <span>{progress > 0 ? 'Stopping…' : tapHint ? 'Hold 0.6s' : label}</span>
    </button>
  );
}
