# Test Fixtures (Recorded Landmark JSON)

Real recorded `LandmarkClip` JSON clips exported from **TestLab** live here.

- `squat-demo.json`, `squat-barbell.json` — real MediaPipe PoseLandmarker extractions from the two bundled Wikimedia Commons reference videos (CC BY 3.0 / CC BY-SA 4.0).
- `tests/sdk.test.ts` locks the squat regression counts and scores.
- `tests/backside.test.ts` auto-detects optional clips for the remaining exercises: name them `armRaise-*.json`, `kneeExtension-*.json`, `lunge-*.json`. Until real recordings exist those suites are reported as skipped. Never fabricate landmark recordings.

Export from TestLab: run a set or analyze a video, then **Save JSON**.
