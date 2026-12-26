import { useEffect, useRef } from 'react';
import { makeDemoCapture, type CapturedRep, type MotionTier } from '../sdk';
import { mountKinetiqStage } from '../ui/gl/stage';
import { runSplashReveal } from '../ui/motion';
import { MarkArrow } from '../ui/components/Marks';
import { RollText } from '../ui/components/RollText';

interface SplashScreenProps {
  tier: MotionTier;
  latestCapture: CapturedRep | null;
  onEnter: () => void;
  onQuickMeasure: () => void;
  onWebglError: () => void;
}

export function SplashScreen({
  tier,
  latestCapture,
  onEnter,
  onQuickMeasure,
  onWebglError,
}: SplashScreenProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const usingReference = !latestCapture?.frames?.length;

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let revert: (() => void) | undefined;
    void runSplashReveal(el, tier).then((fn) => {
      revert = fn;
    });
    return () => revert?.();
  }, [tier]);

  useEffect(() => {
    const box = stageRef.current;
    if (!box) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;

    // Display user's real captured frames if available, otherwise clean reference rig posture
    const frames =
      latestCapture?.frames ??
      makeDemoCapture({ exercise: 'squat', fault: null, label: 'Reference calibration rig' }).frames;

    void mountKinetiqStage({
      container: box,
      frames,
      animate: tier !== 'minimal',
      isCancelled: () => cancelled,
      onWebglError,
    }).then((handle) => {
      if (cancelled) {
        handle?.dispose();
      } else {
        dispose = handle?.dispose;
      }
    });

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [latestCapture, tier, onWebglError]);

  return (
    <section ref={rootRef} className="splash-screen">
      <div className="outlined-plate-num splash-plate-num" data-splash-num aria-hidden>
        00
      </div>

      <div className="splash-copy">
        <span className="eyebrow" data-splash-meta data-reveal>
          Plate 00 · Chronophotography SDK
        </span>

        <h1 className="display splash-title" data-splash-title data-reveal>
          KINETIQ
        </h1>

        <p className="editorial measure u-text-lead"  data-splash-meta data-reveal>
          The body as a measured instrument. Camera frames become joint geometry, repetition plates, and plain-spoken form cues on this device.
        </p>

        <div  data-splash-meta data-reveal className="u-flex u-wrap u-gap-4 u-items-center">
          <button type="button" className="btn-primary" onClick={onEnter}>
            <RollText text="Enter studio" /> <MarkArrow size={16} />
          </button>
          <button type="button" className="btn-secondary" onClick={onQuickMeasure}>
            Skip to measurement
          </button>
        </div>

        <p className="ash u-text-sm u-mt-2"  data-splash-meta data-reveal>
          All video and 33-landmark inference remain inside your browser. No frames are uploaded.
        </p>
      </div>

      <div
        ref={stageRef}
        className="splash-stage"
        role="img"
        aria-label={
          usingReference
            ? 'Three-dimensional chronophotography reference rig using synthetic landmarks'
            : 'Three-dimensional replay of your captured repetition'
        }
      >
        {usingReference && <span className="splash-rig-note">Reference calibration rig (synthetic landmarks)</span>}
      </div>
    </section>
  );
}
