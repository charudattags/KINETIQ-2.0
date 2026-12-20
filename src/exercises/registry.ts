import type { ExerciseAnalyzer, ExerciseId, ExerciseMeta } from '../sdk/types';
import { squatAnalyzer, squatMeta } from './squat';
import { armRaiseAnalyzer, armRaiseMeta } from './armRaise';
import { kneeExtensionAnalyzer, kneeExtensionMeta } from './kneeExtension';
import { lungeAnalyzer, lungeMeta } from './lunge';

const factories: Record<ExerciseId, () => ExerciseAnalyzer> = {
  squat: squatAnalyzer,
  armRaise: armRaiseAnalyzer,
  kneeExtension: kneeExtensionAnalyzer,
  lunge: lungeAnalyzer,
};

export const EXERCISES: ExerciseMeta[] = [squatMeta, armRaiseMeta, kneeExtensionMeta, lungeMeta];

export const EXERCISE_BY_ID: Record<ExerciseId, ExerciseMeta> = {
  squat: squatMeta,
  armRaise: armRaiseMeta,
  kneeExtension: kneeExtensionMeta,
  lunge: lungeMeta,
};

export function createAnalyzer(id: ExerciseId): ExerciseAnalyzer {
  return factories[id]();
}

export const isExerciseId = (value: string): value is ExerciseId => value in factories;
