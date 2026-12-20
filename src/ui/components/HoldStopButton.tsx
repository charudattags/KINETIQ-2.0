import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 650;
const CIRCUMFERENCE = 2 * Math.PI * 9;

/**
 * Press-and-hold destructive Stop ring so sets cannot be ended accidentally mid-rep.
 */
export function HoldStopButton({
  onStop,
  label = 'Hold to stop',
}: {
  onStop: () => void;
  label?: string;
}) {
  const [progress, setProgress] = useState(0);
  const holdingRef = useRef(false);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  const firedRef = useRef(false);

  const cancelHold = () => {
    holdingRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    setProgress(0);
  };

  const beginHold = () => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    firedRef.current = false;
    startRef.current = performance.now();

    const step = (now: number) => {
      if (!holdingRef.current) return;
      const frac = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(frac);
      if (frac >= 1 && !firedRef.current) {
        firedRef.current = true;
        cancelHold();
        onStop();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => () => cancelHold(), []);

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
        <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(232,227,214,0.22)" strokeWidth="1.5" />
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="#FF4D1F"
          strokeWidth="2"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <span>{progress > 0 ? 'Stopping…' : label}</span>
    </button>
  );
}
