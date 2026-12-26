# KINETIQ — Body Measurement Studio & Exercise Assessment SDK

**KINETIQ** is an on-device computer-vision exercise assessment SDK and web studio built around browser-local MediaPipe `PoseLandmarker` (`@mediapipe/tasks-vision`). All video processing happens locally in the browser; no camera frames or recordings leave the device.

> **Disclaimer:** Exercise-support tool, not a replacement for a physiotherapist, especially after surgery. Stop if you feel pain.

---

## Quick Start

```bash
npm install
npm run dev      # Starts Vite dev server at http://127.0.0.1:5180/
npm run audit    # Strict token/boundary/DOM slop check + tsc --noEmit + vitest run
npm run smoke    # Playwright smoke: 3 viewports, simulated set, focus/overflow checks
npm run verify   # audit + smoke
npm run build    # Production bundle (index.html + examples/embed.html)
npm run preview  # Serve production dist/
```

---

## Architecture & SDK Boundary

- **Pure Assessment SDK (`/src/sdk/index.ts`, `/src/core/`, `/src/exercises/`, `/src/feedback/`):**
  - Strictly DOM-free (aside from the caller-supplied `HTMLVideoElement`), testable headlessly in Node via `runClipHeadlessly()`.
  - `/src/app/`, `/src/screens/`, and `/src/ui/` import **only** from `src/sdk/index.ts`.
  - Independent loops: pose inference runs via `requestVideoFrameCallback` (fallback `requestAnimationFrame`) separately from UI animation rendering.
- **Included Exercises & 3D Biomechanics:**
  - `squat` (Bodyweight Squat): depth flexion, forward trunk lean, 3D pelvis-plane knee valgus, hip-height shift, bilateral knee symmetry.
  - `armRaise` (Lateral Arm Raise): bilateral shoulder abduction, elbow flexion, scapular shrugging, L/R asymmetry + post-op cap.
  - `kneeExtension` (Seated Knee Extension): terminal extension angle, eccentric lowering control, trunk compensation.
  - `lunge` (Reverse Lunge): front knee flexion, sagittal knee-over-toe projection, frontal valgus, upright torso control.
- **Calibration, Ghost Replay & Coaching:**
  - `CalibrationTracker` locks upright resting posture over `1.4s` (optional bypass via `Skip calibration` or the `Setup` auto-calibrate toggle).
  - `correctiveKinematics.ts` computes limb-length-preserving 3D IK target trajectories (`GhostReplayRenderer`) with interpolated keyframe playback.
  - `PhysioAgent` provides offline clinical coaching with mandatory red-flag escalation, plus optional user-configured OpenAI-compatible multi-turn endpoint settings.
- **Standalone SDK Embed:**
  - See [examples/embed.html](examples/embed.html) (`/examples/embed.html` in dev or `dist/examples/embed.html` after `npm run build`).

---

## Verification & Fixtures

- **Automated tests (`tests/sdk.test.ts`, `tests/backside.test.ts`):** Runs unit math, `OneEuroFilter`, state-machine hysteresis, side-view gating, occlusion resilience, 3D corrective kinematics, calibration rules, per-exercise weekly stats, rule/target consistency, video sampling planner, physio red-flag escalation, and real MediaPipe fixture regressions (`tests/fixtures/squat-demo.json`, `tests/fixtures/squat-barbell.json`).
- **Video analysis:** uploaded/reference videos are analysed frame-by-frame (seek + detect) with a progress bar and Cancel; sampling re-plans automatically when CPU inference is slow, and only clips with 15+ tracked frames are saved.
- **Adding Additional User/Exercise Clips:**
  1. Run a webcam set or video file in `02 Measure` (`Save clip`) or `05 Lab`.
  2. Export the 33-landmark `LandmarkClip` JSON via **`Save JSON`** in `05 Lab`.
  3. Place captured `.json` files in `tests/fixtures/` to extend headless regression coverage for Arm Raise, Knee Extension, or Lunge. Name them `armRaise-*.json`, `kneeExtension-*.json`, or `lunge-*.json`; `tests/backside.test.ts` auto-detects them and shows skipped suites until real recordings exist. Only squat ships with real fixtures.
- **Reference Videos (`/public/reference/videos/`):**
  - `squat-demo.webm`: FitnessScape via Wikimedia Commons (**CC BY 3.0**).
  - `squat-barbell.webm`: Barbell squat demonstration via Wikimedia Commons (**CC BY-SA 4.0**).

---

## Branches & Rollback

- `main`: Active integrated release branch.
- `v0-features-baseline`: Annotated baseline tag prior to the KINETIQ visual overhaul (`git checkout v0-features-baseline` to revert).
