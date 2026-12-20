import type { ExerciseId, FaultCode, FaultSpec, MetricExtremes, RepScore, Severity } from '../sdk/types';

const SEVERITY_PENALTY: Record<Severity, number> = {
  high: 26,
  medium: 15,
  low: 8,
};

const SYMMETRY_FAULTS = new Set<FaultCode>([
  'ASYMMETRIC_SHIFT',
  'ASYMMETRIC_RAISE',
  'KNEE_ASYMMETRY',
]);

const ROM_FAULTS = new Set<FaultCode>([
  'SHALLOW_DEPTH',
  'INCOMPLETE_ROM',
  'INCOMPLETE_EXTENSION',
]);

export interface ScoreInput {
  exerciseId: ExerciseId;
  faults: FaultSpec[];
  romDeg: number;
  romTarget: number;
  peaks: Record<string, MetricExtremes>;
}

/**
 * Computes a deterministic 0..100 quality score for a completed repetition.
 * Pure function with zero DOM dependency.
 */
export function scoreRep(input: ScoreInput): RepScore {
  const romTarget = Math.max(1, input.romTarget);
  const romRatio = Math.min(1, Math.max(0, input.romDeg / romTarget));
  let romScore = Math.round(romRatio * 100);

  let controlScore = 100;
  let symmetryScore = 100;

  for (const f of input.faults) {
    const penalty = SEVERITY_PENALTY[f.severity];
    if (ROM_FAULTS.has(f.code)) {
      romScore = Math.max(0, romScore - Math.round(penalty * 0.7));
    } else if (SYMMETRY_FAULTS.has(f.code)) {
      symmetryScore = Math.max(0, symmetryScore - penalty * 1.4);
    } else {
      controlScore = Math.max(0, controlScore - penalty);
    }
  }

  // Smooth penalty from measured bilateral difference even below fault threshold
  const asymPeak = input.peaks.asym?.max ?? input.peaks.kneeAsym?.max;
  if (typeof asymPeak === 'number' && Number.isFinite(asymPeak)) {
    const mildPenalty = input.peaks.kneeAsym ? Math.min(15, Math.max(0, (asymPeak - 8) * 0.8)) : Math.min(15, asymPeak * 80);
    symmetryScore = Math.max(0, Math.round(symmetryScore - mildPenalty * 0.35));
  }

  const total = Math.max(
    0,
    Math.min(100, Math.round(romScore * 0.35 + controlScore * 0.45 + symmetryScore * 0.2)),
  );

  const grade: RepScore['grade'] =
    input.faults.length === 0 ? 'clean' : total >= 75 ? 'minor' : 'fault';

  return {
    total,
    romScore: Math.round(romScore),
    controlScore: Math.round(controlScore),
    symmetryScore: Math.round(symmetryScore),
    grade,
  };
}
