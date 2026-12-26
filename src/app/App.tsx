import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addProfile,
  buildBackupPayload,
  clearAllData,
  deleteProfile,
  DISCLAIMER,
  EXERCISE_BY_ID,
  loadClips,
  loadProfiles,
  loadSessions,
  makeDemoCapture,
  onStorageError,
  PhysioAgent,
  restoreBackup,
  saveClip,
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
import { readPalette } from '../ui/palette';
import { RollText } from '../ui/components/RollText';
import { hashToScreen, navTabForScreen, NAV_TABS, screenToHash, type NavTabId, type ScreenId } from '../ui/router';
import { effectiveMotionTier, useReducedMotionPreference } from '../ui/tier';
import { FilmGateTransition } from '../ui/components/FilmGateTransition';
import { KinetiqNav } from '../ui/components/KinetiqNav';
import { MarkBrand, MarkCross } from '../ui/components/Marks';
import { SplashScreen } from '../screens/SplashScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { WorkoutScreen, type LiveSummary, type PendingRunAction } from '../screens/WorkoutScreen';
import { SummaryScreen } from '../screens/SummaryScreen';
import { ReplayScreen } from '../screens/ReplayScreen';
import { PhysioScreen, type ChatMessage } from '../screens/PhysioScreen';
import { ProgressScreen } from '../screens/ProgressScreen';
import { TestLabScreen } from '../screens/TestLabScreen';
import { SettingsScreen, type StudioSettings } from '../screens/SettingsScreen';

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
  const [screen, setScreen] = useState<ScreenId>(() =>
    typeof window !== 'undefined' ? hashToScreen(window.location.hash) ?? 'splash' : 'splash',
  );
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [profileId, setProfileId] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const profilePopoverRef = useRef<HTMLDivElement | null>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileTag, setNewProfileTag] = useState('Session log');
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
  const [practiceNonce, setPracticeNonce] = useState(0);
  const [storageError, setStorageError] = useState<EngineError | null>(null);
  const [webglWarning, setWebglWarning] = useState(false);
  const [recordedClips, setRecordedClips] = useState<Array<{ id: string; label: string; clip: LandmarkClip }>>([]);
  const [pendingRun, setPendingRun] = useState<PendingRunAction | null>(null);
  const [studio, setStudio] = useState<StudioSettings>({
    angles: true,
    autoCalibrate: true,
    modelQuality: 'full',
    skeletonStyle: 'clinical',
    motionTier: 'cinematic',
  });
  const [agent] = useState(() => new PhysioAgent());
  const [llmReady, setLlmReady] = useState(agent.llmEnabled);

  const reducedMotion = useReducedMotionPreference();
  const activeTier = effectiveMotionTier(studio.motionTier, reducedMotion);
  const palette = useMemo(() => readPalette(), []);

  const refresh = useCallback(async () => {
    const [nextProfiles, nextSessions] = await Promise.all([loadProfiles(), loadSessions()]);
    setProfiles(nextProfiles);
    setAllSessions(nextSessions);
    return nextProfiles;
  }, []);

  useEffect(() => onStorageError(setStorageError), []);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const popover = profilePopoverRef.current;
    const first = popover?.querySelector<HTMLElement>('button, input');
    first?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        profileTriggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popover?.contains(target) || profileTriggerRef.current?.contains(target)) return;
      setProfileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [nextProfiles, nextSessions, nextClips] = await Promise.all([
        loadProfiles(),
        loadSessions(),
        loadClips(),
      ]);
      if (!alive) return;
      setProfiles(nextProfiles);
      setAllSessions(nextSessions);
      setRecordedClips(nextClips.map((c) => ({ id: c.id, label: c.label, clip: c.clip })));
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
    const onHashChange = () => {
      const parsed = hashToScreen(window.location.hash);
      if (parsed && parsed !== screen) setScreen(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [screen]);

  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const sessions = useMemo(
    () => allSessions.filter((s) => s.userId === profile?.id),
    [allSessions, profile?.id],
  );
  const weekly = useMemo(() => summariseWeek(sessions), [sessions]);

  const navigate = (next: ScreenId) => {
    setProfileMenuOpen(false);
    setScreen(next);
    if (typeof window !== 'undefined') {
      const targetHash = screenToHash(next);
      if (window.location.hash !== targetHash) window.location.hash = targetHash;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleNavTab = (tab: NavTabId) => {
    navigate(tab);
  };

  const handleCapture = useCallback((capture: CapturedRep) => {
    setCaptures((prev) => [capture, ...prev].slice(0, 16));
    setActiveCapture(capture);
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
    navigate('summary');
  };

  const handleAddProfile = async (name: string, tag: string) => {
    const id = `tester_${Date.now().toString(36)}`;
    await addProfile({
      id,
      name,
      tag,
      note: 'Added from KINETIQ studio.',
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
      download(`kinetiq-sessions-${date}.csv`, toCsv(allSessions, profiles), 'text/csv;charset=utf-8');
    } else {
      download(
        `kinetiq-backup-${date}.json`,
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
    setRecordedClips([]);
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
    setRecordedClips((prev) => [{ id, label, clip }, ...prev].slice(0, 16));
    void saveClip({ id, label, clip, createdAt: new Date().toISOString() });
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
    navigate('physio');
  };

  const handleWebglError = useCallback(() => setWebglWarning(true), []);

  if (!booted || !profile) {
    return (
      <div className="kinetiq-shell u-justify-center u-items-center">
        <span className="eyebrow">Initializing KINETIQ</span>
      </div>
    );
  }

  if (screen === 'splash') {
    return (
      <div className="kinetiq-shell">
        <SplashScreen
          tier={activeTier}
          latestCapture={activeCapture}
          onEnter={() => navigate('home')}
          onQuickMeasure={() => {
            setPendingRun({ kind: 'camera' });
            navigate('workout');
          }}
          onWebglError={handleWebglError}
        />
        <footer className="kinetiq-footer">
          <span>{DISCLAIMER}</span>
          <span>On-device only · Zero cloud video</span>
        </footer>
      </div>
    );
  }

  const activeTab = navTabForScreen(screen);
  const currentTabLabel = NAV_TABS.find((t) => t.id === activeTab)?.label ?? screen;

  return (
    <div className={`kinetiq-shell ${screen === 'workout' || screen === 'calibration' ? 'is-live' : ''}`}>
      <FilmGateTransition
        transitionKey={screen}
        tier={screen === 'workout' ? 'minimal' : activeTier}
        label={currentTabLabel}
      />

      <header className="kinetiq-topbar">
        <button type="button" className="brand-mark-btn" onClick={() => navigate('home')}>
          <MarkBrand size={26} />
          <span className="brand-word">KINETIQ</span>
          <span className="brand-meta">On-device SDK</span>
        </button>

        <KinetiqNav active={activeTab} onSelect={handleNavTab} />

        <div className="topbar-actions">
          <button
            type="button"
            ref={profileTriggerRef}
            className="profile-trigger"
            onClick={() => setProfileMenuOpen((v) => !v)}
            aria-expanded={profileMenuOpen}
            aria-controls="profile-switcher"
          >
            <span>{profile.name}</span>
          </button>
        </div>

        {profileMenuOpen && (
          <div
            id="profile-switcher"
            ref={profilePopoverRef}
            className="profile-popover"
            role="dialog"
            aria-modal="false"
            aria-label="Switch tester profile"
          >
            <div className="u-flex u-justify-space-between u-items-center">
              <span className="eyebrow">Testers ({profiles.length})</span>
              <button
                type="button"
                className="btn-outline u-min-w-44px u-justify-center"
                
                aria-label="Close tester switcher"
                onClick={() => setProfileMenuOpen(false)}
              >
                <MarkCross size={15} />
              </button>
            </div>
            <div className="u-grid u-gap-2">
              {profiles.map((p) => (
                <div key={p.id} className="u-flex u-gap-2">
                  <button
                    type="button"
                    className={`btn-outline ${p.id === profile.id ? 'is-active' : ''} u-flex-1 u-justify-space-between`}
                    
                    onClick={() => {
                      setProfileId(p.id);
                      setProfileMenuOpen(false);
                    }}
                  >
                    <span>{p.name}</span>
                    <span className="ash u-fs-078rem">
                      {p.tag}
                    </span>
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      className="btn-outline u-min-w-44px u-justify-center"
                      
                      aria-label={`Delete ${p.name}`}
                      onClick={() => void handleDeleteProfile(p.id)}
                    >
                      <MarkCross size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form
              
              onSubmit={(e) => {
                e.preventDefault();
                if (!newProfileName.trim()) return;
                void handleAddProfile(newProfileName.trim(), newProfileTag.trim() || 'Session log');
                setNewProfileName('');
                setProfileMenuOpen(false);
              }}
             className="u-grid u-gap-2 u-pt-2 u-border-top">
              <input
                className="field-input"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="New tester name"
                aria-label="New tester name"
              />
              <input
                className="field-input"
                value={newProfileTag}
                onChange={(e) => setNewProfileTag(e.target.value)}
                placeholder="Focus tag"
                aria-label="Focus tag"
              />
              <button type="submit" className="btn-primary" disabled={!newProfileName.trim()}>
                <RollText text="Create tester" />
              </button>
            </form>
          </div>
        )}
      </header>

      {(storageError || webglWarning) && (
        <div className="plate-page u-pb-0px">
          {storageError && (
            <div className="alert-strip u-mb-3" role="alert">
              <span>
                <strong>{storageError.title}:</strong> {storageError.message}
              </span>
              <button type="button" className="btn-secondary" onClick={() => handleExport('json')}>
                Export JSON backup
              </button>
            </div>
          )}
          {webglWarning && (
            <div className="alert-strip" role="status">
              <span>
                <strong>WebGL unavailable (WEBGL_UNAVAILABLE):</strong> 3D view disabled; 2D motion-study plates remain active.
              </span>
              <button type="button" className="btn-secondary" onClick={() => setWebglWarning(false)}>
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      <main className="kinetiq-main">
        {screen === 'home' && (
          <HomeScreen
            profile={profile}
            exercise={exercise}
            rehab={rehab}
            weekly={weekly}
            latestSession={sessions[sessions.length - 1] ?? null}
            onExercise={setExercise}
            onRehab={setRehab}
            onStartCamera={() => {
              setPendingRun({ kind: 'camera' });
              navigate('workout');
            }}
            onStartSimulated={() => {
              setPendingRun({ kind: 'simulated' });
              navigate('workout');
            }}
            onStartVideoFile={(file) => {
              setPendingRun({ kind: 'video', videoSource: file, exerciseId: exercise, note: file.name });
              navigate('workout');
            }}
            onRunReferenceVideo={() => {
              setPendingRun({
                kind: 'video',
                videoSource: '/reference/videos/squat-demo.webm',
                exerciseId: 'squat',
                note: 'CC-BY Squat Demo',
              });
              navigate('workout');
            }}
            onOpenProgress={() => navigate('progress')}
            onOpenCoach={() => navigate('physio')}
            onOpenReplay={() => navigate('replay')}
          />
        )}

        {(screen === 'workout' || screen === 'calibration') && (
          <WorkoutScreen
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
              navigate('replay');
            }}
            onAsk={openQuestion}
            onSaveSession={handleSaveSession}
            onSessionComplete={handleSessionComplete}
            onSummary={setLiveSummary}
            onOpenSettings={() => navigate('settings')}
            onOpenTestLab={() => navigate('testlab')}
            onSaveClip={handleSaveClip}
            pendingRun={pendingRun}
            onPendingRunConsumed={() => setPendingRun(null)}
            angles={studio.angles}
            autoCalibrate={studio.autoCalibrate}
            skeletonStyle={studio.skeletonStyle}
            modelQuality={studio.modelQuality}
            motionTier={activeTier}
            bestHistoricalScore={weekly.bestScore}
            forceGhost={practiceNonce}
            onAngles={(value) => setStudio((prev) => ({ ...prev, angles: value }))}
            onModelQuality={(modelQuality) => setStudio((prev) => ({ ...prev, modelQuality }))}
            onTierChange={(motionTier) => setStudio((prev) => ({ ...prev, motionTier }))}
          />
        )}

        {screen === 'summary' && (
          <SummaryScreen
            session={summarySession ?? sessions[sessions.length - 1] ?? null}
            tier={activeTier}
            onStartMeasure={() => navigate('workout')}
            onInspectCapture={(capture) => {
              setActiveCapture(capture);
              navigate('replay');
            }}
            onOpenProgress={() => navigate('progress')}
            onAsk={openQuestion}
            onWebglError={handleWebglError}
          />
        )}

        {screen === 'replay' && (
          <ReplayScreen
            capture={activeCapture}
            captures={captures}
            palette={palette}
            profile={profile}
            onSelect={setActiveCapture}
            onDemo={handleDemo}
            onAsk={openQuestion}
            onPractice={() => {
              setPracticeNonce((n) => n + 1);
              if (activeCapture) setExercise(activeCapture.exerciseId);
              setPendingRun({ kind: 'camera' });
              navigate('workout');
            }}
          />
        )}

        {screen === 'physio' && (
          <PhysioScreen
            agent={agent}
            profile={profile}
            context={physioContext}
            messages={messages}
            setMessages={setMessages}
            pendingQuestion={pendingQuestion}
            onPendingHandled={() => setPendingQuestion(null)}
            capture={activeCapture}
            lastRep={liveSummary.lastRep}
            rehab={rehab}
            onInspect={(capture) => {
              setActiveCapture(capture);
              navigate('replay');
            }}
            onOpenSettings={() => navigate('settings')}
            weeklyAccuracy={weekly.accuracy}
            weeklySessions={weekly.sessions}
          />
        )}

        {screen === 'progress' && (
          <ProgressScreen
            profile={profile}
            profiles={profiles}
            sessions={sessions}
            allSessions={allSessions}
            weekly={weekly}
            onSelectProfile={setProfileId}
            onOpenSummary={(session) => {
              setSummarySession(session);
              navigate('summary');
            }}
            onOpenPhysio={() => navigate('physio')}
            onExport={handleExport}
            onImportBackup={handleRestoreBackup}
            onAddTester={(name) => void handleAddProfile(name, 'Session log')}
          />
        )}

        {screen === 'testlab' && (
          <TestLabScreen
            recordedClips={recordedClips}
            onPlayClipInLive={(clip) => {
              setPendingRun({ kind: 'clip', clip });
              navigate('workout');
            }}
            onAnalyzeVideoInLive={(source, exId, note) => {
              setPendingRun({ kind: 'video', videoSource: source, exerciseId: exId, note });
              navigate('workout');
            }}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            agent={agent}
            settings={studio}
            onSettings={(patch) => setStudio((prev) => ({ ...prev, ...patch }))}
            onSaved={() => setLlmReady(agent.llmEnabled)}
            onRestoreBackup={handleRestoreBackup}
            onClearData={handleClearData}
          />
        )}
      </main>

      <footer className="kinetiq-footer">
        <span>{DISCLAIMER}</span>
        <span>
          {llmReady ? 'On-device video · hybrid coach' : 'On-device only'} · Video never leaves browser
        </span>
      </footer>
    </div>
  );
}
