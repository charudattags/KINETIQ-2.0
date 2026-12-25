import type { ExerciseId, FaultCode } from '../sdk/types';
import type { SessionRecord, UserProfile } from './db';

export interface DayBucket {
  dateISO: string;
  label: string;
  reps: number;
  cleanReps: number;
  accuracy: number;
  sessions: number;
  isToday: boolean;
}

export interface ExerciseRomStats {
  exerciseId: ExerciseId;
  sessions: number;
  avgRom: number;
  romGain: number;
}

export interface WeekSummary {
  accuracy: number;
  cleanReps: number;
  totalReps: number;
  sessions: number;
  romGain: number;
  rom: number;
  primaryExercise: ExerciseId | null;
  byExercise: ExerciseRomStats[];
  streak: number;
  deltaAccuracy: number;
  bestScore: number;
  days: DayBucket[];
  faultTotals: Array<{ code: FaultCode; count: number }>;
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const dayKey = (iso: string) => localDateKey(new Date(iso));

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Excludes any seeded sessions so accuracy and ROM claims only reflect real sessions. */
export function realSessionsOnly(sessions: SessionRecord[]): SessionRecord[] {
  return sessions.filter((s) => !s.isSeed && s.source !== 'seed');
}

export function summariseWeek(rawSessions: SessionRecord[], now = new Date()): WeekSummary {
  const sessions = realSessionsOnly(rawSessions);
  const today = startOfDay(now);
  const days: DayBucket[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = localDateKey(d);
    const daySessions = sessions.filter((s) => dayKey(s.dateISO) === key);
    const reps = daySessions.reduce((a, s) => a + s.totalReps, 0);
    const cleanReps = daySessions.reduce((a, s) => a + s.goodReps, 0);
    days.push({
      dateISO: key,
      label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
      reps,
      cleanReps,
      accuracy: reps ? Math.round((cleanReps / reps) * 100) : 0,
      sessions: daySessions.length,
      isToday: i === 0,
    });
  }

  const totalReps = days.reduce((a, d) => a + d.reps, 0);
  const cleanReps = days.reduce((a, d) => a + d.cleanReps, 0);
  const accuracy = totalReps ? Math.round((cleanReps / totalReps) * 100) : 0;
  const weekSessions = days.reduce((a, d) => a + d.sessions, 0);

  const activeDays = sessions.filter((s) => {
    const diff = (today.getTime() - startOfDay(new Date(s.dateISO)).getTime()) / 86400000;
    return diff >= 0 && diff <= 6;
  });
  const avg = (list: SessionRecord[]) =>
    list.length ? list.reduce((a, s) => a + s.avgRomDegrees, 0) / list.length : 0;

  // Group ROM metrics strictly by exercise so knee flexion is never averaged with shoulder abduction
  const byExMap = new Map<ExerciseId, SessionRecord[]>();
  for (const s of activeDays) {
    const arr = byExMap.get(s.exerciseId) ?? [];
    arr.push(s);
    byExMap.set(s.exerciseId, arr);
  }
  const byExercise: ExerciseRomStats[] = [...byExMap.entries()].map(([exerciseId, list]) => {
    const early = list.slice(0, Math.max(1, Math.floor(list.length / 2)));
    const late = list.slice(Math.max(1, Math.floor(list.length / 2)));
    const gain = list.length >= 2 && late.length ? Math.round(avg(late) - avg(early)) : 0;
    return {
      exerciseId,
      sessions: list.length,
      avgRom: Math.round(avg(list)),
      romGain: gain,
    };
  });
  const primary = byExercise.sort((a, b) => b.sessions - a.sessions)[0] ?? null;
  const romGain = primary?.romGain ?? 0;
  const primaryRom = primary?.avgRom ?? 0;
  const primaryExercise = primary?.exerciseId ?? null;

  let streak = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = localDateKey(d);
    const has = sessions.some((s) => dayKey(s.dateISO) === key);
    if (has) streak += 1;
    else if (i > 0) break;
    else if (i === 0 && !has) {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yKey = localDateKey(yesterday);
      if (!sessions.some((s) => dayKey(s.dateISO) === yKey)) break;
    }
  }

  const previousWeek = sessions.filter((s) => {
    const diff = (today.getTime() - startOfDay(new Date(s.dateISO)).getTime()) / 86400000;
    return diff > 6 && diff <= 13;
  });
  const prevReps = previousWeek.reduce((a, s) => a + s.totalReps, 0);
  const prevClean = previousWeek.reduce((a, s) => a + s.goodReps, 0);
  const prevAccuracy = prevReps ? (prevClean / prevReps) * 100 : 0;

  const faultMap = new Map<FaultCode, number>();
  for (const s of activeDays) {
    for (const [code, count] of Object.entries(s.faultsByCode)) {
      faultMap.set(code as FaultCode, (faultMap.get(code as FaultCode) ?? 0) + (count ?? 0));
    }
  }
  const faultTotals = [...faultMap.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const bestScore = sessions.reduce((best, s) => Math.max(best, s.bestRepScore ?? 0), 0);

  return {
    accuracy,
    cleanReps,
    totalReps,
    sessions: weekSessions,
    romGain,
    rom: primaryRom,
    primaryExercise,
    byExercise,
    streak,
    deltaAccuracy: prevAccuracy ? Math.round(accuracy - prevAccuracy) : 0,
    bestScore,
    days,
    faultTotals,
  };
}

export interface CohortRow {
  profile: UserProfile;
  sessions: number;
  accuracy: number;
  cleanReps: number;
  totalReps: number;
  faultReduction: number;
  lastActiveISO: string | null;
  topFault: FaultCode | null;
}

export function cohortSummary(profiles: UserProfile[], rawSessions: SessionRecord[]): CohortRow[] {
  const sessions = realSessionsOnly(rawSessions);
  return profiles.map((profile) => {
    const mine = sessions.filter((s) => s.userId === profile.id);
    const totalReps = mine.reduce((a, s) => a + s.totalReps, 0);
    const cleanReps = mine.reduce((a, s) => a + s.goodReps, 0);
    const accuracy = totalReps ? Math.round((cleanReps / totalReps) * 100) : 0;
    const firstHalf = mine.slice(0, Math.max(1, Math.floor(mine.length / 2)));
    const secondHalf = mine.slice(Math.max(1, Math.floor(mine.length / 2)));
    const firstFaults = firstHalf.reduce((a, s) => a + s.faultCount, 0) / Math.max(1, firstHalf.length);
    const secondFaults = secondHalf.reduce((a, s) => a + s.faultCount, 0) / Math.max(1, secondHalf.length);
    const faultReduction = firstFaults ? Math.round(((firstFaults - secondFaults) / firstFaults) * 100) : 0;
    const map = new Map<FaultCode, number>();
    for (const s of mine) {
      for (const [code, count] of Object.entries(s.faultsByCode)) {
        map.set(code as FaultCode, (map.get(code as FaultCode) ?? 0) + (count ?? 0));
      }
    }
    const topFault = [...map.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return {
      profile,
      sessions: mine.length,
      accuracy,
      cleanReps,
      totalReps,
      faultReduction,
      lastActiveISO: mine.length ? mine[mine.length - 1].dateISO : null,
      topFault,
    };
  });
}
