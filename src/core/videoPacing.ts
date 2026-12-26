export const MAX_VIDEO_FRAMES = 900;
export const DEFAULT_ANALYSIS_BUDGET_MS = 45000;
const LAST_FRAME_GUARD_MS = 16;

/** Evenly spaced monotonic sample times across a clip, capped at maxFrames. */
export function planVideoSampleTimes(
  durationMs: number,
  fps = 30,
  maxFrames = MAX_VIDEO_FRAMES,
  fromMs = 0,
): number[] {
  const dur = Math.max(0, durationMs);
  const start = Math.max(0, Math.min(fromMs, dur));
  const end = Math.max(start, dur - LAST_FRAME_GUARD_MS);
  const span = end - start;
  if (span <= 0) return [start];
  const step = 1000 / Math.max(1, fps);
  const wanted = Math.floor(span / step) + 1;
  const count = Math.max(1, Math.min(maxFrames, wanted));
  const actual = count > 1 ? span / (count - 1) : 0;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(Math.round((start + actual * i) * 10) / 10);
  }
  return out;
}

/**
 * Re-plans the remaining samples once inference latency is known, so slow
 * CPU/WASM fallback still covers the whole clip in a bounded wall time.
 */
export function planAdaptiveRemaining(opts: {
  fromMs: number;
  durationMs: number;
  avgLatencyMs: number;
  budgetMs?: number;
  maxFps?: number;
}): number[] {
  const dur = Math.max(0, opts.durationMs);
  const start = Math.max(0, Math.min(opts.fromMs, dur));
  const end = Math.max(start, dur - LAST_FRAME_GUARD_MS);
  const span = end - start;
  if (span <= 0) return [start];
  const budget = opts.budgetMs ?? DEFAULT_ANALYSIS_BUDGET_MS;
  const affordable = Math.floor(budget / Math.max(1, opts.avgLatencyMs));
  const wanted = Math.floor(span / (1000 / Math.max(1, opts.maxFps ?? 30))) + 1;
  const count = Math.max(3, Math.min(wanted, Math.max(3, affordable), 600));
  const actual = count > 1 ? span / (count - 1) : 0;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(Math.round((start + actual * i) * 10) / 10);
  }
  return out;
}
