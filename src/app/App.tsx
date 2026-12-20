import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  addProfile,
  buildBackupPayload,
  clearAllData,
  deleteProfile,
  DISCLAIMER,
  EXERCISE_BY_ID,
  loadProfiles,
  loadSessions,
  makeDemoCapture,
  onStorageError,
  PhysioAgent,
  restoreBackup,
  saveSession,
  summariseWeek,
  toCsv,
  type CapturedRep,
  type EngineError,
  type ExerciseId,
  type FaultCode,
  type LandmarkClip,
  type SessionContext,
  type SessionRecord,
  type UserProfile,
} from '../sdk';
import { effectiveMotionTier, useReducedMotionPreference } from '../ui/tier';
import { BrandMark, IconAlert, IconMoon, IconPulse, IconSun } from './icons';
import { NavDock, type ViewId } from './components/NavDock';
import { ProfileSwitcher } from './components/ProfileSwitcher';
import { SettingsSheet, type StudioSettings } from './components/SettingsSheet';
import { LiveStudio, type LiveSummary, type PendingVideoSource } from './views/LiveStudio';
import { SummaryView } from './views/SummaryView';
import { ReplayStudio } from './views/ReplayStudio';
import { PhysioView, type ChatMessage } from './views/PhysioView';
import { ProgressView } from './views/ProgressView';
import { TestLabView } from './views/TestLabView';
import { PALETTES, THEME_SEEDS, motionTransition, springDefault, type ColorMode, type ThemeSeed } from './theme';

const VIEW_ORDER: ViewId[] = ['live', 'summary', 'replay', 'physio', 'progress', 'testlab'];

const variants = {
  enter: (direction: number) => ({ x: direction * 52, opacity: 0, scale: 0.995 }),
  center: { x: 0, opacity: 1, scale: 1 },
  exit: (direction: number) => ({ x: direction * -38, opacity: 0, scale: 0.995 }),
};

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

function download(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const emptySummary: LiveSummary = {
  reps: 0,
  goodReps: 0,
  avgRom: 0,
  dominantFault: null,
  exerciseId: 'squat',
  lastRep: null,
};

export default function App() {
  const [view, setView] = useState<ViewId>('live');
  const [direction, setDirection] = useState(1);
  const [seed, setSeed] = useState<ThemeSeed>(() =>
    readStored('marey.seed', ['mint', 'cobalt', 'coral', 'terracotta'], 'mint'),
  );
  const [mode, setMode] = useState<ColorMode>(() => readStored('marey.mode', ['dark', 'light'], 'dark'));
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [allSessions, setAllSessions] = useState<SessionRecord[]>([]);
  const [booted, setBooted] = useState(false);
  const [exercise, setExercise] = useState<ExerciseId>('squat');
  const [rehab, setRehab] = useState(false);
  const [captures, setCaptures] = useState<CapturedRep[]>([]);
  const [activeCapture, setActiveCapture] = useState<CapturedRep | null>(null);
  const [summarySession, setSummarySession] = useState<SessionRecord | null>(null);
  const [liveSummary, setLiveSummary] = useState<LiveSummary>(emptySummary);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [practiceNonce, setPracticeNonce] = useState(0);
  const [insight, setInsight] = useState(false);
  const [storageError, setStorageError] = useState<EngineError | null>(null);
  const [recordedClips, setRecordedClips] = useState<Array<{ id: string; label: string; clip: LandmarkClip }>>([]);
  const [pendingClip, setPendingClip] = useState<LandmarkClip | null>(null);
  const [pendingVideo, setPendingVideo] = useState<PendingVideoSource | null>(null);
  const [studio, setStudio] = useState<StudioSettings>({
    angles: true,
    modelQuality: 'full',
    skeletonStyle: 'clinical',
    motionTier: 'cinematic',
  });
  const [agent] = useState(() => new PhysioAgent());
  const [llmReady, setLlmReady] = useState(agent.llmEnabled);

  const reducedMotion = useReducedMotionPreference();
  const activeTier = effectiveMotionTier(studio.motionTier, reducedMotion);

  const refresh = useCallback(async () => {
    const [nextProfiles, nextSessions] = await Promise.all([loadProfiles(), loadSessions()]);
    setProfiles(nextProfiles);
    setAllSessions(nextSessions);
    return nextProfiles;
  }, []);

  useEffect(() => onStorageError(setStorageError), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [nextProfiles, nextSessions] = await Promise.all([loadProfiles(), loadSessions()]);
      if (!alive) return;
      setProfiles(nextProfiles);
      setAllSessions(nextSessions);
      setProfileId((current) =>
        nextProfiles.some((p) => p.id === current) ? current : nextProfiles[0]?.id ?? '',
      );
      setBooted(true);
      setLlmReady(agent.llmEnabled);
    })();
    return () => {
      alive = false;
    };
  }, [agent]);

  useEffect(() => {
    try {
      localStorage.setItem('marey.seed', seed);
      localStorage.setItem('marey.mode', mode);
    } catch {
      /* storage unavailable */
    }
  }, [seed, mode]);

  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const sessions = useMemo(
    () => allSessions.filter((s) => s.userId === profile?.id),
    [allSessions, profile?.id],
  );
  const weekly = useMemo(() => summariseWeek(sessions), [sessions]);
  const palette = PALETTES[seed];

  const changeView = (next: ViewId) => {
    if (next === view) return;
    setDirection(VIEW_ORDER.indexOf(next) > VIEW_ORDER.indexOf(view) ? 1 : -1);
    setView(next);
    if (next === 'physio') setInsight(false);
  };

  const handleCapture = useCallback((capture: CapturedRep) => {
    setCaptures((prev) => [capture, ...prev].slice(0, 16));
    setActiveCapture(capture);
    setInsight(true);
  }, []);

  const handleSaveSession = useCallback(
    async (session: SessionRecord) => {
      await saveSession(session);
      await refresh();
    },
    [refresh],
  );

  const handleSessionComplete = (session: SessionRecord) => {
    setSummarySession(session);
    changeView('summary');
  };

  const handleAddProfile = async (name: string, tag: string) => {
    const id = `tester_${Date.now().toString(36)}`;
    await addProfile({
      id,
      name,
      tag,
      note: 'Added from the assessment studio.',
      kind: 'guest',
      createdAt: new Date().toISOString(),
    });
    await refresh();
    setProfileId(id);
  };

  const handleDeleteProfile = async (id: string) => {
    await deleteProfile(id);
    const next = await refresh();
    setProfileId((current) => (current === id ? next[0]?.id ?? '' : current));
  };

  const handleDemo = (fault: FaultCode | null) => {
    const capture = makeDemoCapture({ exercise, fault, rehab });
    capture.id = `demo_${fault ?? 'clean'}_${Date.now().toString(36)}`;
    setCaptures((prev) => [capture, ...prev].slice(0, 16));
    setActiveCapture(capture);
  };

  const handleExport = (kind: 'json' | 'csv') => {
    const date = new Date().toISOString().slice(0, 10);
    if (kind === 'csv') {
      download(`marey-sessions-${date}.csv`, toCsv(allSessions, profiles), 'text/csv;charset=utf-8');
    } else {
      download(
        `marey-backup-${date}.json`,
        JSON.stringify(buildBackupPayload(profiles, allSessions), null, 2),
        'application/json',
      );
    }
  };

  const handleRestoreBackup = async (rawJson: string) => {
    const res = await restoreBackup(rawJson);
    const next = await refresh();
    setProfileId((current) => (next.some((p) => p.id === current) ? current : next[0]?.id ?? ''));
    return res;
  };

  const handleClearData = async () => {
    await clearAllData();
    const next = await refresh();
    setSummarySession(null);
    setCaptures([]);
    setActiveCapture(null);
    setProfileId(next[0]?.id ?? '');
  };

  const handleSaveClip = (clip: LandmarkClip) => {
    const id = `clip_${Date.now().toString(36)}`;
    const tag =
      clip.source === 'camera'
        ? 'webcam'
        : clip.source === 'video'
          ? 'video'
          : clip.source === 'simulated'
            ? 'sim'
            : 'clip';
    const label = `${EXERCISE_BY_ID[clip.exerciseId].short} · ${tag} · ${clip.frames.length}f`;
    setRecordedClips((prev) => [{ id, label, clip }, ...prev]);
  };

  const physioContext: SessionContext = useMemo(() => {
    const exerciseId = liveSummary.reps > 0 ? liveSummary.exerciseId : exercise;
    const meta = EXERCISE_BY_ID[exerciseId];
    return {
      profileName: profile?.name ?? 'Athlete',
      exerciseId,
      exerciseName: meta.name,
      reps: liveSummary.reps,
      goodReps: liveSummary.goodReps,
      avgRom: liveSummary.avgRom,
      dominantFault:
        liveSummary.dominantFault ??
        activeCapture?.result.faults[0]?.code ??
        weekly.faultTotals[0]?.code ??
        null,
      rehab,
      lastRep: liveSummary.lastRep ?? activeCapture?.result ?? null,
      weeklyAccuracy: weekly.accuracy,
      weeklySessions: weekly.sessions,
      recentFaults: activeCapture?.result.faults.map((f) => f.code) ?? [],
    };
  }, [liveSummary, exercise, profile?.name, activeCapture, rehab, weekly]);

  const openQuestion = (question: string) => {
    setPendingQuestion(question);
    changeView('physio');
  };

  if (!booted || !profile) {
    return (
      <div className="boot">
        <span className="boot-mark">
          <BrandMark size={44} />
        </span>
        <span className="boot-text">Loading MAREY studio</span>
        <span className="boot-bar" />
      </div>
    );
  }

  return (
    <div className="app" data-seed={seed} data-mode={mode}>
      <div className="ambient" aria-hidden />

      <header className="topbar">
        <button type="button" className="brand" onClick={() => changeView('live')}>
          <span className="brand-mark">
            <BrandMark size={30} />
          </span>
          <span className="brand-name">MAREY</span>
          <span className="brand-tag mono">ON-DEVICE SDK</span>
        </button>

        <div className="topbar-right">
          <div className="seed-switch" role="group" aria-label="Theme seed">
            {THEME_SEEDS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`seed-dot ${seed === item.id ? 'is-active' : ''}`}
                style={{ background: item.primary }}
                onClick={() => setSeed(item.id)}
                aria-label={item.label}
                aria-pressed={seed === item.id}
                title={item.label}
              />
            ))}
          </div>
          <button
            type="button"
            className="icon-pill"
            onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
            aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title="Appearance"
          >
            {mode === 'dark' ? <IconSun size={17} /> : <IconMoon size={17} />}
          </button>
          <span className="topbar-divider" />
          <ProfileSwitcher
            profiles={profiles}
            activeId={profile.id}
            onSelect={setProfileId}
            onAdd={handleAddProfile}
            onDelete={handleDeleteProfile}
          />
        </div>
      </header>

      {storageError && (
        <div
          className="inline-alert"
          role="alert"
          style={{
            position: 'fixed',
            top: 'calc(var(--topbar-h) + 8px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            maxWidth: 640,
          }}
        >
          <IconAlert size={16} />
          <span>
            <strong>{storageError.title}:</strong> {storageError.message}
          </span>
          <button type="button" className="link-btn" onClick={() => handleExport('json')}>
            Export backup
          </button>
        </div>
      )}

      <main className="app-main">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={view}
            className="view-host"
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={motionTransition(springDefault, reducedMotion)}
          >
            {view === 'live' && (
              <LiveStudio
                profile={profile}
                exercise={exercise}
                onExercise={setExercise}
                rehab={rehab}
                onRehab={setRehab}
                palette={palette}
                activeCapture={activeCapture}
                onCapture={handleCapture}
                onInspect={(capture) => {
                  setActiveCapture(capture);
                  changeView('replay');
                }}
                onAsk={openQuestion}
                onSaveSession={handleSaveSession}
                onSessionComplete={handleSessionComplete}
                onSummary={setLiveSummary}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenTestLab={() => changeView('testlab')}
                onSaveClip={handleSaveClip}
                pendingClip={pendingClip}
                onPendingClipConsumed={() => setPendingClip(null)}
                pendingVideo={pendingVideo}
                onPendingVideoConsumed={() => setPendingVideo(null)}
                angles={studio.angles}
                skeletonStyle={studio.skeletonStyle}
                modelQuality={studio.modelQuality}
                motionTier={activeTier}
                bestHistoricalScore={weekly.bestScore}
                forceGhost={practiceNonce}
                onAngles={(value) => setStudio((prev) => ({ ...prev, angles: value }))}
                onStyle={(skeletonStyle) => setStudio((prev) => ({ ...prev, skeletonStyle }))}
                onModelQuality={(modelQuality) => setStudio((prev) => ({ ...prev, modelQuality }))}
                onTierChange={(motionTier) => setStudio((prev) => ({ ...prev, motionTier }))}
              />
            )}
            {view === 'summary' && (
              <SummaryView
                session={summarySession ?? sessions[sessions.length - 1] ?? null}
                captures={captures}
                accent={palette.primary}
                faultColor={palette.fault}
                onStartLive={() => changeView('live')}
                onInspectCapture={(capture) => {
                  setActiveCapture(capture);
                  changeView('replay');
                }}
                onOpenProgress={() => changeView('progress')}
                onAsk={openQuestion}
              />
            )}
            {view === 'replay' && (
              <ReplayStudio
                capture={activeCapture}
                captures={captures}
                palette={palette}
                profile={profile}
                onSelect={setActiveCapture}
                onDemo={handleDemo}
                onAsk={openQuestion}
                onPractice={() => {
                  setPracticeNonce((n) => n + 1);
                  changeView('live');
                }}
              />
            )}
            {view === 'physio' && (
              <PhysioView
                agent={agent}
                profile={profile}
                context={physioContext}
                messages={messages}
                setMessages={setMessages}
                pendingQuestion={pendingQuestion}
                onPendingHandled={() => setPendingQuestion(null)}
                capture={activeCapture}
                lastRep={liveSummary.lastRep}
                exercise={exercise}
                rehab={rehab}
                onInspect={(capture) => {
                  setActiveCapture(capture);
                  changeView('replay');
                }}
                onOpenSettings={() => setSettingsOpen(true)}
                weeklyAccuracy={weekly.accuracy}
                weeklySessions={weekly.sessions}
              />
            )}
            {view === 'progress' && (
              <ProgressView
                profile={profile}
                profiles={profiles}
                sessions={sessions}
                allSessions={allSessions}
                weekly={weekly}
                accent={palette.primary}
                onSelectProfile={setProfileId}
                onOpenSummary={(session) => {
                  setSummarySession(session);
                  changeView('summary');
                }}
                onExport={handleExport}
                onImportBackup={handleRestoreBackup}
                onAddTester={(name) => void handleAddProfile(name, 'Live testing')}
              />
            )}
            {view === 'testlab' && (
              <TestLabView
                recordedClips={recordedClips}
                onPlayClipInLive={(clip) => {
                  setPendingClip(clip);
                  changeView('live');
                }}
                onAnalyzeVideoInLive={(source, exerciseId, note) => {
                  setPendingVideo({ source, exerciseId, note });
                  changeView('live');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <NavDock view={view} onChange={changeView} insight={insight} />

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        agent={agent}
        settings={studio}
        onSettings={(patch) => setStudio((prev) => ({ ...prev, ...patch }))}
        onSaved={() => setLlmReady(agent.llmEnabled)}
        onRestoreBackup={handleRestoreBackup}
        onClearData={handleClearData}
      />

      <div className={`agent-status ${llmReady ? 'is-online' : ''}`}>
        <IconPulse size={13} />
        {llmReady ? 'Hybrid agent online' : 'On-device only'}
      </div>

      <footer
        className="tiny muted"
        style={{
          position: 'fixed',
          bottom: 4,
          left: 16,
          zIndex: 15,
          maxWidth: '55vw',
          pointerEvents: 'none',
          opacity: 0.78,
        }}
      >
        {DISCLAIMER}
      </footer>
    </div>
  );
}
