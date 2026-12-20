import { useState } from 'react';
import type { ExerciseId, HeadlessAssessmentReport, LandmarkClip } from '../../sdk';
import {
  EXERCISE_BY_ID,
  faultLabel,
  parseLandmarkClip,
  runClipHeadlessly,
} from '../../sdk';
import { IconArrow, IconCheck, IconDownload, IconPlay, IconTarget } from '../icons';

const REFERENCE_VIDEOS: Array<{ title: string; url: string; exerciseId: ExerciseId; license: string }> = [
  {
    title: 'Squat demonstration (FitnessScape)',
    url: '/reference/videos/squat-demo.webm',
    exerciseId: 'squat',
    license: 'CC BY 3.0 · Wikimedia Commons',
  },
  {
    title: 'Barbell back squat demonstration',
    url: '/reference/videos/squat-barbell.webm',
    exerciseId: 'squat',
    license: 'CC BY-SA 4.0 · Wikimedia Commons',
  },
];

interface TestLabViewProps {
  recordedClips: Array<{ id: string; label: string; clip: LandmarkClip }>;
  onPlayClipInLive: (clip: LandmarkClip) => void;
  onAnalyzeVideoInLive: (source: File | string, exerciseId?: ExerciseId, note?: string) => void;
}

export function TestLabView({ recordedClips, onPlayClipInLive, onAnalyzeVideoInLive }: TestLabViewProps) {
  const [activeClip, setActiveClip] = useState<LandmarkClip | null>(recordedClips[0]?.clip ?? null);
  const [report, setReport] = useState<HeadlessAssessmentReport | null>(() =>
    recordedClips[0] ? runClipHeadlessly(recordedClips[0].clip) : null,
  );
  const [smooth, setSmooth] = useState(true);
  const [jsonInput, setJsonInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const evaluate = (clip: LandmarkClip, useSmooth = smooth) => {
    setError(null);
    setActiveClip(clip);
    setReport(runClipHeadlessly(clip, { smooth: useSmooth }));
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = await file.text();
      const clip = parseLandmarkClip(raw);
      evaluate(clip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse landmark JSON.');
    }
  };

  const handlePasteRun = () => {
    if (!jsonInput.trim()) return;
    try {
      const clip = parseLandmarkClip(jsonInput);
      evaluate(clip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid landmark JSON.');
    }
  };

  const downloadActiveClip = () => {
    if (!activeClip) return;
    const blob = new Blob([JSON.stringify(activeClip, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marey-${activeClip.exerciseId}-${activeClip.recordedAt.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <section className="view progress-view">
      <header className="progress-head">
        <div>
          <span className="eyebrow">
            <IconTarget size={15} /> Headless engine verification
          </span>
          <h1 className="progress-title">TestLab</h1>
          <p className="progress-sub">
            Run the UI-free MAREY SDK directly against real recorded landmark JSON clips. No synthetic reference clips are fabricated here.
          </p>
        </div>
        <div className="progress-head-actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label className="btn btn-primary small-btn" style={{ cursor: 'pointer' }}>
            <IconPlay size={15} /> Analyze video (.mp4 / .webm)
            <input
              type="file"
              accept="video/*,.mp4,.webm,.ogv,.mov"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onAnalyzeVideoInLive(file, undefined, file.name);
              }}
            />
          </label>
          <label className="btn btn-tonal small-btn" style={{ cursor: 'pointer' }}>
            <IconDownload size={15} /> Load landmark JSON
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </label>
          {activeClip && (
            <>
              <button type="button" className="btn btn-tonal small-btn" onClick={() => onPlayClipInLive(activeClip)}>
                <IconPlay size={15} /> Play in Live Studio
              </button>
              <button type="button" className="btn btn-ghost small-btn" onClick={downloadActiveClip}>
                <IconDownload size={15} /> Save JSON
              </button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="inline-alert" style={{ marginBottom: 16 }}>
          <span>{error}</span>
        </div>
      )}

      <section className="session-band" style={{ marginBottom: 20 }}>
        <div className="band-head">
          <h2 className="band-title">Open-license reference videos (CC-BY)</h2>
          <span className="band-note muted small">Processed on-device via MediaPipe PoseLandmarker</span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {REFERENCE_VIDEOS.map((vid) => (
            <button
              key={vid.url}
              type="button"
              className="btn btn-tonal small-btn"
              onClick={() => onAnalyzeVideoInLive(vid.url, vid.exerciseId, vid.title)}
            >
              <IconPlay size={14} /> {vid.title} ({vid.license})
            </button>
          ))}
        </div>
      </section>

      <section className="session-band" style={{ marginBottom: 20 }}>
        <div className="band-head">
          <h2 className="band-title">Recorded clips from this session</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }} className="small muted">
            <input
              type="checkbox"
              checked={smooth}
              onChange={(e) => {
                setSmooth(e.target.checked);
                if (activeClip) evaluate(activeClip, e.target.checked);
              }}
            />
            One-Euro smoothing
          </label>
        </div>

        {recordedClips.length === 0 ? (
          <div className="empty-row">
            <IconTarget size={20} />
            <div>
              <strong>No live-recorded clips yet.</strong>
              <p className="muted small">
                Start the camera in Live Studio, perform a set, and click &ldquo;Save clip&rdquo; in the HUD to capture a real landmark JSON recording, or upload a recorded `.json` file above.
              </p>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {recordedClips.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn small-btn ${activeClip === item.clip ? 'btn-primary' : 'btn-tonal'}`}
                onClick={() => evaluate(item.clip)}
              >
                {item.label} <IconArrow size={13} />
              </button>
            ))}
          </div>
        )}
      </section>

      {report && activeClip && (
        <>
          <div className="hero-metrics">
            <div className="hero-metric">
              <span className="hero-label">Reps counted</span>
              <span className="hero-value">{report.totalReps}</span>
              <span className="hero-note">{report.goodReps} clean</span>
            </div>
            <div className="hero-metric">
              <span className="hero-label">Average score</span>
              <span className="hero-value">
                {report.avgScore}
                <small>/100</small>
              </span>
              <span className="hero-note">best {report.bestScore}/100</span>
            </div>
            <div className="hero-metric">
              <span className="hero-label">Average ROM</span>
              <span className="hero-value">
                {Math.round(report.avgRomDeg)}
                <small>°</small>
              </span>
              <span className="hero-note">{EXERCISE_BY_ID[report.exerciseId].short}</span>
            </div>
            <div className="hero-metric">
              <span className="hero-label">Headless runtime</span>
              <span className="hero-value">
                {report.elapsedMs.toFixed(1)}
                <small>ms</small>
              </span>
              <span className="hero-note">
                {report.frameCount} frames · {activeClip.source ?? 'file'}
              </span>
            </div>
          </div>

          <section className="session-band">
            <div className="band-head">
              <h2 className="band-title">Rep-by-rep headless output</h2>
              <span className="band-note mono">{report.rehab ? 'rehab protocol' : 'standard protocol'}</span>
            </div>
            {report.reps.length === 0 ? (
              <p className="muted small">No complete repetitions detected in this clip.</p>
            ) : (
              <div className="session-rows">
                {report.reps.map((cap) => (
                  <div className="session-row" key={cap.id}>
                    <span className="mono">REP {String(cap.result.index).padStart(2, '0')}</span>
                    <span>
                      <IconCheck size={14} /> Score {cap.result.score.total}/100
                    </span>
                    <span className="mono">
                      ROM {Math.round(cap.result.romDeg)}° · Depth {Math.round(cap.result.depthDeg)}°
                    </span>
                    <span className="mono">{(cap.result.durationMs / 1000).toFixed(2)}s</span>
                    <span>
                      {cap.result.faults.length
                        ? cap.result.faults.map((f) => faultLabel(f.code)).join(', ')
                        : 'Clean'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <section className="session-band" style={{ marginTop: 20 }}>
        <div className="band-head">
          <h2 className="band-title">Paste landmark JSON</h2>
        </div>
        <textarea
          rows={4}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder='{"version":1,"exerciseId":"squat","rehab":false,"fps":30,"frames":[...]}'
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 10,
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(0,0,0,0.25)',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '0.78rem',
          }}
        />
        <div style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-tonal small-btn" onClick={handlePasteRun} disabled={!jsonInput.trim()}>
            Run headless check
          </button>
        </div>
      </section>
    </section>
  );
}
