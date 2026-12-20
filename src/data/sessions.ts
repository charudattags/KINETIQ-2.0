import {
  readFallback,
  withDb,
  writeFallback,
  type SessionRecord,
  type UserProfile,
} from './db';

const DEFAULT_PROFILE: Omit<UserProfile, 'createdAt'> = {
  id: 'local_athlete',
  name: 'Local athlete',
  tag: 'On-device session log',
  note: 'All captures and session logs stay locally on this device.',
  kind: 'guest',
};

export async function loadProfiles(): Promise<UserProfile[]> {
  const list = await withDb(
    async (database) => {
      const all = await database.getAll('profiles');
      return all.sort((a, b) => a.name.localeCompare(b.name));
    },
    () => readFallback().profiles.sort((a, b) => a.name.localeCompare(b.name)),
  );

  if (list.length > 0) return list;

  // Create one clean default local profile with ZERO invented sessions.
  const initial: UserProfile = {
    ...DEFAULT_PROFILE,
    createdAt: new Date().toISOString(),
  };
  await addProfile(initial);
  return [initial];
}

export async function loadSessions(userId?: string, includeSeed = false): Promise<SessionRecord[]> {
  const rows = await withDb(
    async (database) => {
      const all = userId
        ? await database.getAllFromIndex('sessions', 'byUser', userId)
        : await database.getAll('sessions');
      return all.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    },
    () => {
      const all = readFallback().sessions;
      return all
        .filter((s) => !userId || s.userId === userId)
        .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    },
  );
  return includeSeed ? rows : rows.filter((s) => !s.isSeed && s.source !== 'seed');
}

export async function saveSession(session: SessionRecord): Promise<void> {
  await withDb(
    async (database) => {
      await database.put('sessions', session);
    },
    () => {
      const data = readFallback();
      data.sessions = [...data.sessions.filter((s) => s.id !== session.id), session];
      writeFallback(data);
    },
  );
}

export async function addProfile(profile: UserProfile): Promise<void> {
  await withDb(
    async (database) => {
      await database.put('profiles', profile);
    },
    () => {
      const data = readFallback();
      data.profiles = [...data.profiles.filter((p) => p.id !== profile.id), profile];
      writeFallback(data);
    },
  );
}

export async function deleteProfile(id: string): Promise<void> {
  await withDb(
    async (database) => {
      const tx = database.transaction(['profiles', 'sessions'], 'readwrite');
      await tx.objectStore('profiles').delete(id);
      const keys = await tx.objectStore('sessions').index('byUser').getAllKeys(id);
      for (const key of keys) await tx.objectStore('sessions').delete(key);
      await tx.done;
    },
    () => {
      const data = readFallback();
      data.profiles = data.profiles.filter((p) => p.id !== id);
      data.sessions = data.sessions.filter((s) => s.userId !== id);
      writeFallback(data);
    },
  );
}

export async function clearAllData(): Promise<void> {
  await withDb(
    async (database) => {
      const tx = database.transaction(['profiles', 'sessions'], 'readwrite');
      await tx.objectStore('profiles').clear();
      await tx.objectStore('sessions').clear();
      await tx.done;
    },
    () => {
      writeFallback({ profiles: [], sessions: [] });
    },
  );
}
