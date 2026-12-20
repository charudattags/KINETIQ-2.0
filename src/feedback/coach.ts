import type { ActiveFault, FaultCode, LiveCue } from '../sdk/types';

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export class LiveCoach {
  private cueId = 0;
  private cueCode: FaultCode | null = null;
  private cueAt = 0;
  private current: LiveCue | null = null;

  reset(): void {
    this.cueCode = null;
    this.cueAt = 0;
    this.current = null;
  }

  update(
    activeFaults: ActiveFault[],
    nowMs: number,
  ): { cue: LiveCue | null; spokenText?: { text: string; code: FaultCode } } {
    const topFault = [...activeFaults].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
    )[0];

    if (topFault) {
      const changed = this.cueCode !== topFault.code;
      if (changed || nowMs - this.cueAt > 4500) {
        this.cueId += 1;
        this.cueCode = topFault.code;
        this.cueAt = nowMs;
        this.current = {
          id: this.cueId,
          code: topFault.code,
          cue: topFault.cue,
          message: topFault.message,
          severity: topFault.severity,
        };
        return {
          cue: this.current,
          spokenText: { text: topFault.cue, code: topFault.code },
        };
      }
      this.current = {
        id: this.cueId,
        code: topFault.code,
        cue: topFault.cue,
        message: topFault.message,
        severity: topFault.severity,
      };
      return { cue: this.current };
    }

    if (this.cueCode && nowMs - this.cueAt > 3800) {
      this.cueCode = null;
      this.current = null;
    }
    return { cue: this.current };
  }
}
