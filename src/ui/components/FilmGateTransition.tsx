import { useEffect, useRef, useState } from 'react';
import type { MotionTier } from '../../sdk';
import { loadGsap } from '../motion';

/**
 * Film-gate shutter wipe with frame counter ticking 01 -> 24 on route change.
 */
export function FilmGateTransition({
  transitionKey,
  tier,
  label,
}: {
  transitionKey: string;
  tier: MotionTier;
  label: string;
}) {
  const gateRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [frameNo, setFrameNo] = useState(1);
  const firstMount = useRef(true);
  const tierRef = useRef(tier);
  tierRef.current = tier;

  useEffect(() => {
    if (firstMount.current) {
      firstMount.current = false;
      return;
    }
    const activeTier = tierRef.current;
    if (activeTier === 'minimal') {
      setVisible(false);
      return;
    }

    let cancelled = false;
    setVisible(true);
    setFrameNo(1);

    const start = performance.now();
    const totalMs = activeTier === 'cinematic' ? 480 : 300;
    let raf = 0;

    // Hard safety timeout ensures the shutter overlay can never stay stuck visible
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setVisible(false);
    }, totalMs + 140);

    const tickCounter = (now: number) => {
      if (cancelled) return;
      const frac = Math.min(1, (now - start) / totalMs);
      setFrameNo(Math.max(1, Math.min(24, Math.round(1 + frac * 23))));
      if (frac < 1) raf = requestAnimationFrame(tickCounter);
    };
    raf = requestAnimationFrame(tickCounter);

    let ctxRevert: (() => void) | undefined;
    void loadGsap().then((gsap) => {
      if (cancelled || !gateRef.current) return;
      const el = gateRef.current;
      const ctx = gsap.context(() => {
        gsap.fromTo(
          el,
          { clipPath: 'inset(0 0 100% 0)', opacity: 1 },
          {
            clipPath: 'inset(0 0 0% 0)',
            duration: totalMs / 2000,
            ease: 'power3.inOut',
            yoyo: true,
            repeat: 1,
            onComplete: () => {
              if (!cancelled) setVisible(false);
            },
          },
        );
      });
      ctxRevert = () => ctx.revert();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      if (raf) cancelAnimationFrame(raf);
      ctxRevert?.();
      setVisible(false);
    };
  }, [transitionKey]);

  if (!visible) return null;

  return (
    <div ref={gateRef} className="shutter-gate" aria-hidden>
      <div>
        <span className="eyebrow">Exposure plate</span>
        <div className="display" style={{ fontSize: 'var(--text-title)', marginTop: 4 }}>
          {label}
        </div>
      </div>
      <div className="shutter-counter numeral">{String(frameNo).padStart(2, '0')} / 24</div>
    </div>
  );
}
