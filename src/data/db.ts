import { openDB, type IDBPDatabase } from 'idb';
import type { EngineError, ExerciseId, FaultCode, LandmarkClip, RecordedFrame, RepScore } from '../sdk/types';

export interface UserProfile {
  id: string;
  name: string;
  tag: string;
  note: string;
  kind: 'rehab' | 'strength' | 'shoulder' | 'guest';
  createdAt: string;
}

export interface StoredFaultSummary {
  code: FaultCode;
  measured: number;
  target: number;
  unit: 'deg' | 'ratio' | 'cm' | 'ms';
}

export interface StoredRepSummary {
  index: number;
  good: boolean;
  romDeg: number;
  depthDeg: number;
  durationMs: number;
  score: RepScore;
  faults: FaultCode[];
  faultDetails?: StoredFaultSummary[];
  strip?: RecordedFrame[];
  replayFrames?: RecordedFrame[];
}

export interface SessionRecord {
  id: string;
  userId: string;
  exerciseId: ExerciseId;
  dateISO: string;
  totalReps: number;
  goodReps: number;
  faultCount: number;
  avgRomDegrees: number;
  formAccuracyPct: number;
  avgScore?: number;
  bestRepScore?: number;
  dominantFault: FaultCode | null;
  durationSec: number;
  faultsByCode: Partial<Record<FaultCode, number>>;
  source: 'live' | 'clip' | 'seed';
  rehab?: boolean;
  isSeed?: boolean;
  note?: string;
  reps?: StoredRepSummary[];
}

export interface StoredClipEntry {
  id: string;
  label: string;
  clip: LandmarkClip;
  createdAt: string;
}

export interface KinetiqDB {
  profiles: UserProfile;
  sessions: SessionRecord;
  clips: StoredClipEntry;
}

const DB_NAME = 'kinetiq';
const DB_VERSION = 2;
const LS_KEY = 'kinetiq.storage.v1';

let dbPromise: Promise<IDBPDatabase<KinetiqDB>> | null = null;
let dbRetryAfter = 0;
const DB_RETRY_COOLDOWN_MS = 5000;
let lastStorageError: EngineError | null = null;
const storageListeners = new Set<(err: EngineError | null) => void>();

function notifyStorageError(err: EngineError | null): void {
  lastStorageError = err;
  for (const listener of storageListeners) listener(err);
}

export function onStorageError(listener: (err: EngineError | null) => void): () => void {
  storageListeners.add(listener);
  return () => storageListeners.delete(listener);
}

export function getLastStorageError(): EngineError | null {
  return lastStorageError;
}

function makeStorageError(err: unknown): EngineError {
  const isQuota = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22);
  return {
    code: 'STORAGE_FAILED',
    title: isQuota ? 'Browser storage is full' : 'Local storage unavailable',
    message: isQuota
      ? 'Local storage quota was exceeded. Export a JSON backup and clear old session clips to free space.'
      : 'IndexedDB could not be accessed in this browser context. Export a JSON backup before closing this tab.',
    recoverable: true,
    action: 'Export backup',
  };
}

function db(): Promise<IDBPDatabase<KinetiqDB>> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = openDB<KinetiqDB>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('profiles')) {
          database.createObjectStore('profiles', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('sessions')) {
          const store = database.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('byUser', 'userId');
          store.createIndex('byDate', 'dateISO');
        }
        if (!database.objectStoreNames.contains('clips')) {
          database.createObjectStore('clips', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export interface FallbackStore {
  profiles: UserProfile[];
  sessions: SessionRecord[];
  clips?: StoredClipEntry[];
}

export function readFallback(): FallbackStore {
  if (typeof localStorage === 'undefined') return { profiles: [], sessions: [], clips: [] };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { profiles: [], sessions: [], clips: [] };
    return JSON.parse(raw) as FallbackStore;
  } catch (err) {
    notifyStorageError(makeStorageError(err));
    return { profiles: [], sessions: [], clips: [] };
  }
}

export function writeFallback(data: FallbackStore): void {
  if (typeof localStorage === 'undefined') {
    notifyStorageError(makeStorageError(new Error('localStorage unavailable')));
    return;
  }
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
    notifyStorageError(null);
  } catch (err) {
    notifyStorageError(makeStorageError(err));
    throw err;
  }
}

export async function withDb<T>(
  run: (database: IDBPDatabase<KinetiqDB>) => Promise<T>,
  fallback: () => T,
): Promise<T> {
  if (Date.now() < dbRetryAfter) return fallback();
  try {
    const database = await db();
    const res = await run(database);
    dbRetryAfter = 0;
    notifyStorageError(null);
    return res;
  } catch (err) {
    dbPromise = null;
    dbRetryAfter = Date.now() + DB_RETRY_COOLDOWN_MS;
    notifyStorageError(makeStorageError(err));
    return fallback();
  }
}
