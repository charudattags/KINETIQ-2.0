import { useState } from 'react';
import {
  EXERCISE_BY_ID,
  faultLabel,
  parseLandmarkClip,
  runClipHeadlessly,
  type ExerciseId,
  type HeadlessAssessmentReport,
  type LandmarkClip,
} from '../sdk';
import { MarkArrow, MarkTick } from '../ui/components/Marks';

const REFERENCE_VIDEOS: Array<{ title: string; url: string; exerciseId: ExerciseId; license: string }> = [
  {
    title: 'Squat demonstration (FitnessScape)',
    url: '/reference/videos/squat-demo.webm',
    exerciseId: 'squat',
    license: 'CC BY 3.0',
  },
  {
    title: 'Barbell back squat demonstration',
    url: '/reference/videos/squat-barbell.webm',
    exerciseId: 'squat',
    license: 'CC BY-SA 4.0',
  },
];

export function TestLabScreen({
  recordedClips,
  onPlayClipInLive,
  onAnalyzeVideoInLive,
}: {
  recordedClips: Array<{ id: string; label: string; clip: LandmarkClip }>;
  onPlayClipInLive: (clip: LandmarkClip) => void;
  onAnalyzeVideoInLive: (source: File | string, exerciseId?: ExerciseId, note?: string) => void;
}) {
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
      const clip = parseLandmarkClip(await file.text());
      evaluate(clip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse landmark JSON.');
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
    <section className="plate-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 'var(--sp-4)', marginBottom: 'var(--sp-6)' }}>
        <div>
          <span className="eyebrow">05 · Headless SDK verification</span>
          <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-1)' }}>
            TestLab
          </h1>
          <p className="measure ash" style={{ fontSize: 'var(--text-sm)' }}>
            Run the UI-free engine against real landmark JSON clips or analyze real exercise videos through MediaPipe.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)', alignItems: 'center' }}>
          <label className="btn-primary" style={{ cursor: 'pointer' }}>
            Analyze video (.mp4 / .webm) <MarkArrow size={15} />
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
          <label className="btn-outline" style={{ cursor: 'pointer' }}>
            Load landmark JSON
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </label>
          {activeClip && (
            <>
              <button type="button" className="btn-secondary" onClick={() => onPlayClipInLive(activeClip)}>
                Play clip live
              </button>
              <button type="button" className="btn-secondary" onClick={downloadActiveClip}>
                Save JSON
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="alert-strip" role="alert" style={{ marginBottom: 'var(--sp-4)' }}>
          <span>{error}</span>
        </div>
      )}

      <div className="asymmetric-grid" style={{ marginBottom: 'var(--sp-6)' }}>
        <section className="hairline-block">
          <span className="eyebrow">Open-license reference videos</span>
          <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
            {REFERENCE_VIDEOS.map((vid) => (
              <button
                key={vid.url}
                type="button"
                className="btn-outline"
                style={{ justifyContent: 'space-between' }}
                onClick={() => onAnalyzeVideoInLive(vid.url, vid.exerciseId, vid.title)}
              >
                <span>{vid.title}</span>
                <span className="numeral ash">{vid.license}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="hairline-block">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="eyebrow">Captured clips ({recordedClips.length})</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }} className="ash">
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
            <p className="ash" style={{ marginTop: 'var(--sp-3)', fontSize: 'var(--text-sm)' }}>
              No live-recorded clips yet. Run a camera/video set or load a `.json` file above.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
              {recordedClips.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`btn-outline ${activeClip === item.clip ? 'is-active' : ''}`}
                  onClick={() => evaluate(item.clip)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {report && activeClip && (
        <section className="hairline-block" style={{ marginBottom: 'var(--sp-6)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 'var(--sp-4)', marginBottom: 'var(--sp-4)' }}>
            <div>
              <span className="eyebrow">Reps</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {report.totalReps}
              </div>
              <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
                {report.goodReps} clean
              </span>
            </div>
            <div>
              <span className="eyebrow">Avg score</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {report.avgScore}
              </div>
              <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
                best {report.bestScore}/100
              </span>
            </div>
            <div>
              <span className="eyebrow">Avg ROM</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {Math.round(report.avgRomDeg)}°
              </div>
              <span className="ash" style={{ fontSize: 'var(--text-sm)' }}>
                {EXERCISE_BY_ID[report.exerciseId].short}
              </span>
            </div>
            <div>
              <span className="eyebrow">Headless runtime</span>
              <div className="display numeral" style={{ fontSize: 'var(--text-title)' }}>
                {report.elapsedMs.toFixed(1)}ms
              </div>
              <span className="ash numeral" style={{ fontSize: 'var(--text-sm)' }}>
                {report.frameCount} frames · {activeClip.source ?? 'file'}
              </span>
            </div>
          </div>

          {report.reps.length === 0 ? (
            <p className="ash">No complete repetitions detected in this clip.</p>
          ) : (
            report.reps.map((cap) => (
              <div key={cap.id} className="log-row">
                <span className="numeral">REP {String(cap.result.index).padStart(2, '0')}</span>
                <span className="numeral">
                  <MarkTick size={14} /> {cap.result.score.total}/100
                </span>
                <span className="numeral hide-sm">ROM {Math.round(cap.result.romDeg)}°</span>
                <span className="numeral hide-sm">{(cap.result.durationMs / 1000).toFixed(2)}s</span>
                <span className="ash">
                  {cap.result.faults.length ? cap.result.faults.map((f) => faultLabel(f.code)).join(', ') : 'Clean'}
                </span>
                <span className="numeral ash">{Math.round(cap.result.depthDeg)}°</span>
              </div>
            ))
          )}
        </section>
      )}

      <section className="hairline-block">
        <span className="eyebrow">Paste landmark JSON</span>
        <textarea
          rows={4}
          className="field-input numeral"
          style={{ marginTop: 'var(--sp-3)', fontSize: '0.8rem' }}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder='{"version":1,"exerciseId":"squat","rehab":false,"fps":30,"frames":[...]}'
        />
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <button
            type="button"
            className="btn-outline"
            disabled={!jsonInput.trim()}
            onClick={() => {
              try {
                evaluate(parseLandmarkClip(jsonInput));
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Invalid landmark JSON.');
              }
            }}
          >
            Run headless check
          </button>
        </div>
      </section>
    </section>
  );
}
