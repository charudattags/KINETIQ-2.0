# Real-User Test Protocol (3 to 5 testers)

Purpose: validate rep counting, form cues, and the weekly log with real people on real devices. No fake accounts, testimonials, or invented results are added to the app.

## Before each session
1. Run `npm run dev` on a laptop (or `npm run build && npm run preview` for a production check).
2. Open the studio, press **Calibrate & start camera**, and check lighting (face a window or lamp) and that head and both ankles are in frame.
3. Tap **Setup** and confirm model quality: `Lite` for low-power laptops/phones, `Full` otherwise.

## Script per tester (10 to 15 minutes)
1. **Profile:** create a tester with their first name (no personal data beyond that).
2. **Warm-up:** 3 bodyweight squats, then hold-to-stop to open the Summary screen.
3. **Measured set:** complete 8 to 12 squats at a steady 2–3 second tempo. Press-and-hold **Hold to stop** when finished.
4. **Summary review:** note plate count vs. actual reps, mean score, and whether the called fault matches what they felt.
5. **Replay:** open **Ghost replay** on one rep and check that the corrected joint path looks plausible.
6. **Second exercise:** try the Arm Raise (or Lunge / Seated Knee Extension) set if the tester is comfortable.
7. **Coach:** open **Form Coach**, tap a suggested chip (for example "Fix my shallow depth"), and confirm the answer uses their session numbers.
8. **Reload test:** reload the page and confirm the session is still in **Log**.

## Record (one row per tester)
| Tester | Device / browser | Exercise | Reps done | Reps counted | Faults called | Score | Notes / match? |
| --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |  |

## Pass criteria
- Rep count within ±1 of the actual count on a well-lit frontal/45° view.
- No false reps from standing wobble or single-arm reaches.
- Score and fault cues are explainable from the measured angles shown in the HUD.
- Summary plates and the weekly log persist after reload.
- No camera, model, or storage error states encountered beyond the documented recovery actions.

## Optional: real landmark fixtures
From **05 Lab**, use **Save JSON** on a completed set and place the file in `tests/fixtures/` as `armRaise-*.json`, `kneeExtension-*.json`, or `lunge-*.json`. `npm run audit` will then run the matching regression suite automatically.
