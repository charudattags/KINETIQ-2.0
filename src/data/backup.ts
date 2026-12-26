import { isExerciseId } from '../exercises/registry';
import type { SessionRecord, UserProfile } from './db';
import { addProfile, saveSession } from './sessions';
import { realSessionsOnly } from './stats';

export interface KinetiqBackup {
  app: string;
  version: 1;
  exportedAt: string;
  profiles: UserProfile[];
  sessions: SessionRecord[];
}

export function buildBackupPayload(
  profiles: UserProfile[],
  sessions: SessionRecord[],
): KinetiqBackup {
  return {
    app: 'KINETIQ: On-Device Exercise Assessment',
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles,
    sessions: realSessionsOnly(sessions),
  };
}

export function parseBackupJson(raw: string): { profiles: UserProfile[]; sessions: SessionRecord[] } {
  const parsed = JSON.parse(raw) as Partial<KinetiqBackup>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup JSON format.');
  }
  if (!Array.isArray(parsed.profiles) || !Array.isArray(parsed.sessions)) {
    throw new Error('Backup JSON must contain profiles and sessions arrays.');
  }

  const profiles: UserProfile[] = parsed.profiles
    .filter((p): p is UserProfile => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string'))
    .map((p) => ({
      id: p.id,
      name: p.name.trim() || 'Imported user',
      tag: typeof p.tag === 'string' ? p.tag : 'Imported',
      note: typeof p.note === 'string' ? p.note : '',
      kind: p.kind === 'rehab' || p.kind === 'strength' || p.kind === 'shoulder' ? p.kind : 'guest',
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
    }));

  const sessions: SessionRecord[] = parsed.sessions
    .filter(
      (s): s is SessionRecord =>
        Boolean(
          s &&
            typeof s.id === 'string' &&
            typeof s.userId === 'string' &&
            typeof s.exerciseId === 'string' &&
            isExerciseId(s.exerciseId) &&
            typeof s.dateISO === 'string' &&
            !s.isSeed &&
            s.source !== 'seed',
        ),
    )
    .map((s) => ({
      ...s,
      totalReps: Number(s.totalReps) || 0,
      goodReps: Number(s.goodReps) || 0,
      faultCount: Number(s.faultCount) || 0,
      avgRomDegrees: Number(s.avgRomDegrees) || 0,
      formAccuracyPct: Number(s.formAccuracyPct) || 0,
      durationSec: Number(s.durationSec) || 0,
      faultsByCode: s.faultsByCode ?? {},
      source: s.source === 'clip' ? 'clip' : 'live',
    }));

  return { profiles, sessions };
}

export async function restoreBackup(raw: string): Promise<{ profiles: number; sessions: number }> {
  const { profiles, sessions } = parseBackupJson(raw);
  for (const profile of profiles) await addProfile(profile);
  for (const session of sessions) await saveSession(session);
  return { profiles: profiles.length, sessions: sessions.length };
}

export function toCsv(rawRows: SessionRecord[], profiles: UserProfile[]): string {
  const rows = realSessionsOnly(rawRows);
  const name = (id: string) => profiles.find((p) => p.id === id)?.name ?? id;
  const header = [
    'tester',
    'date',
    'exercise',
    'total_reps',
    'clean_reps',
    'faults',
    'avg_rom_deg',
    'form_accuracy_pct',
    'avg_score',
    'best_rep_score',
    'dominant_fault',
    'duration_sec',
  ];
  const lines = rows.map((r) =>
    [
      name(r.userId),
      r.dateISO.slice(0, 10),
      r.exerciseId,
      r.totalReps,
      r.goodReps,
      r.faultCount,
      Math.round(r.avgRomDegrees),
      Math.round(r.formAccuracyPct),
      Math.round(r.avgScore ?? r.formAccuracyPct),
      Math.round(r.bestRepScore ?? 0),
      r.dominantFault ?? '',
      Math.round(r.durationSec),
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}
