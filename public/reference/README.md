# Reference Exercise Recordings & Open-License Demo Videos

Real recorded `LandmarkClip` JSON exported from **TestLab** belongs in `tests/fixtures/` (see the root README and `tests/fixtures/README.md`). Use names like `squat-clean.json`, `armRaise-clean.json`, `kneeExtension-clean.json`, `lunge-clean.json`; the regression suite auto-detects them.

## Included Open-License Reference Videos (`/public/reference/videos/`)
- `squat-demo.webm` — *Squat - exercise demonstration video.webm* by FitnessScape via Wikimedia Commons, licensed **CC BY 3.0**.
- `squat-barbell.webm` — *Barbell back squat exercise demonstration.webm* via Wikimedia Commons, licensed **CC BY-SA 4.0**.

These videos are processed **on-device** inside KINETIQ through MediaPipe `PoseLandmarker` so you can validate rep counting and extract genuine 33-landmark JSON clips without needing to record yourself. Analysis runs frame-by-frame with progress and Cancel, and adaptive sampling keeps slow CPU fallback usable.
