// KINETIQ SDK — Public Entry Point (the ONLY import surface for UI / external consumers)
export * from './types';
export * from './events';
export * from '../core/geometry';
export { OneEuroFilter, PoseSmoother } from '../core/smoothing';
export { FpsTracker } from '../core/fps';
export { MotionRecorder, extractRepStrip, parseLandmarkClip } from '../core/recorder';
export { planVideoSampleTimes, planAdaptiveRemaining } from '../core/videoPacing';
export { PoseEngine, type ModelQuality, type DetectionResult } from '../core/poseEngine';
export { openCamera, stopCamera, mapCameraError } from '../core/camera';

export { BaseAnalyzer } from '../exercises/exerciseBase';
export { EXERCISES, EXERCISE_BY_ID, createAnalyzer, isExerciseId } from '../exercises/registry';

export { scoreRep, type ScoreInput } from '../feedback/score';
export {
  fault,
  RULES,
  targetFor,
  assessFraming,
  assessEnvironmentWarnings,
  CalibrationTracker,
} from '../feedback/rules';
export { LiveCoach } from '../feedback/coach';
export { VoiceCoach } from '../feedback/voice';

export { KinetiqSession, initialSnapshot, type RenderState, type KinetiqEvents } from './session';
export { runClipHeadlessly, type HeadlessAssessmentReport } from './headless';

export {
  onStorageError,
  getLastStorageError,
  type UserProfile,
  type SessionRecord,
  type StoredRepSummary,
  type StoredFaultSummary,
  type StoredClipEntry,
} from '../data/db';
export {
  loadProfiles,
  loadSessions,
  saveSession,
  loadClips,
  saveClip,
  addProfile,
  deleteProfile,
  clearAllData,
} from '../data/sessions';
export {
  summariseWeek,
  cohortSummary,
  realSessionsOnly,
  type WeekSummary,
  type ExerciseRomStats,
  type DayBucket,
  type CohortRow,
} from '../data/stats';
export {
  buildBackupPayload,
  parseBackupJson,
  restoreBackup,
  toCsv,
  type KinetiqBackup,
} from '../data/backup';

export { PhysioAgent, suggestedChips, DISCLAIMER } from './physio/physioAgent';
export type { SessionContext, PhysioAnswer, LlmSettings } from './physio/physioAgent';
export { FAULT_KNOWLEDGE, TOPICS, RED_FLAG_ANSWER } from './physio/knowledge';

export {
  planFromCapture,
  correctFrame,
  summarizeCorrection,
  jointForFault,
  type CorrectionPlan,
  type CorrectionSummary,
} from './replay/correctiveKinematics';

export { SyntheticPoseSource, motionParams, faultPattern } from './simulator/syntheticPose';
export { makeDemoCapture, faultLabel } from './simulator/demoReps';
