import type { Transition } from 'motion/react';
import type { Palette } from '../ui/renderers/skeletonRenderer';

export type ThemeSeed = 'mint' | 'cobalt' | 'coral' | 'terracotta';
export type ColorMode = 'dark' | 'light';

export interface SeedDef {
  id: ThemeSeed;
  label: string;
  primary: string;
  secondary: string;
  tertiary: string;
}

export const THEME_SEEDS: SeedDef[] = [
  { id: 'mint', label: 'Clinical mint', primary: '#A6F77B', secondary: '#6CE5E8', tertiary: '#FFD166' },
  { id: 'cobalt', label: 'Rehab cobalt', primary: '#9DC0FF', secondary: '#7CE7D1', tertiary: '#FFD166' },
  { id: 'coral', label: 'Kinetic coral', primary: '#FFA48F', secondary: '#FFD166', tertiary: '#A6F77B' },
  { id: 'terracotta', label: 'Warm terracotta', primary: '#F0B48A', secondary: '#C7E8A0', tertiary: '#8FD8E0' },
];

export const PALETTES: Record<ThemeSeed, Palette> = {
  mint: { primary: '#A6F77B', secondary: '#6CE5E8', warn: '#FFD166', fault: '#FF5C77', text: '#F2F6F5' },
  cobalt: { primary: '#9DC0FF', secondary: '#7CE7D1', warn: '#FFD166', fault: '#FF5C77', text: '#F2F6F5' },
  coral: { primary: '#FFA48F', secondary: '#FFD166', warn: '#FFD166', fault: '#FF5C77', text: '#F2F6F5' },
  terracotta: { primary: '#F0B48A', secondary: '#C7E8A0', warn: '#FFD166', fault: '#FF5C77', text: '#F2F6F5' },
};

export const springFast: Transition = { type: 'spring', stiffness: 520, damping: 26, mass: 0.9 };
export const springDefault: Transition = { type: 'spring', stiffness: 360, damping: 24, mass: 1 };
export const springSlow: Transition = { type: 'spring', stiffness: 220, damping: 22, mass: 1.1 };
export const effectsFast: Transition = { duration: 0.15, ease: [0.31, 0.94, 0.34, 1] };
export const effectsDefault: Transition = { duration: 0.2, ease: [0.34, 0.8, 0.34, 1] };

export const isReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

export const PREFERS_REDUCED_MOTION = isReducedMotion();

export const motionTransition = (spring: Transition, reduced = isReducedMotion()): Transition =>
  reduced ? { duration: 0.14, ease: [0.16, 1, 0.3, 1] } : spring;
