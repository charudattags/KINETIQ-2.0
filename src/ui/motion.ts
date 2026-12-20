import type { MotionTier } from '../sdk';

export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const EASE_INOUT = 'cubic-bezier(0.76, 0, 0.24, 1)';
export const EASE_SNAP = 'cubic-bezier(0.5, 0, 0, 1)';

export async function whenFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
}

export async function loadGsap() {
  const mod = await import('gsap');
  return mod.gsap ?? mod.default;
}

/**
 * Choreographed Moment #1: Splash entrance timeline.
 * Animates only transform, opacity, and clip-path after fonts are ready.
 */
export async function runSplashReveal(
  root: HTMLElement,
  tier: MotionTier,
): Promise<() => void> {
  await whenFontsReady();
  const gsap = await loadGsap();

  const ctx = gsap.context(() => {
    if (tier === 'minimal') {
      gsap.fromTo(
        root.querySelectorAll('[data-reveal]'),
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.22, stagger: 0.04, ease: 'power2.out' },
      );
      return;
    }

    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.fromTo(
      root.querySelector('[data-splash-num]'),
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.9 },
    )
      .fromTo(
        root.querySelectorAll('[data-splash-title]'),
        { clipPath: 'inset(0 0 100% 0)', y: 36, opacity: 0 },
        { clipPath: 'inset(0 0 0% 0)', y: 0, opacity: 1, duration: 1.0, stagger: 0.08 },
        '-=0.6',
      )
      .fromTo(
        root.querySelectorAll('[data-splash-meta]'),
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.07 },
        '-=0.55',
      );
  }, root);

  return () => ctx.revert();
}

/**
 * Choreographed Moment #2: Calibration lock-in sweep.
 */
export async function runCalibrationLockReveal(
  root: HTMLElement,
  tier: MotionTier,
): Promise<() => void> {
  const gsap = await loadGsap();
  const ctx = gsap.context(() => {
    if (tier === 'minimal') {
      gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power2.out' });
      return;
    }
    gsap.fromTo(
      root,
      { clipPath: 'inset(0 100% 0 0)', opacity: 0.4 },
      { clipPath: 'inset(0 0% 0 0)', opacity: 1, duration: 0.55, ease: 'power3.inOut' },
    );
  }, root);
  return () => ctx.revert();
}

/**
 * Choreographed Moment #3: Summary reveal across plates & personal-best banner.
 */
export async function runSummaryReveal(
  root: HTMLElement,
  tier: MotionTier,
): Promise<() => void> {
  await whenFontsReady();
  const gsap = await loadGsap();
  const ctx = gsap.context(() => {
    if (tier === 'minimal') {
      gsap.fromTo(
        root.querySelectorAll('[data-summary-item]'),
        { opacity: 0 },
        { opacity: 1, duration: 0.2, stagger: 0.03, ease: 'power2.out' },
      );
      return;
    }

    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.fromTo(
      root.querySelector('[data-summary-hero]'),
      { clipPath: 'inset(0 0 100% 0)', opacity: 0, y: 20 },
      { clipPath: 'inset(0 0 0% 0)', opacity: 1, y: 0, duration: 0.75 },
    ).fromTo(
      root.querySelectorAll('[data-summary-plate]'),
      { opacity: 0, y: 22 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.07 },
      '-=0.35',
    );
  }, root);
  return () => ctx.revert();
}
