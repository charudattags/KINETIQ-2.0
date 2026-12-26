# CLAUDE.md : KINETIQ (persistent project law)

> Place this file in the repo root. Claude Code reads it every session. Layer files (`prompts/layer-XX-*.md`) tell you WHAT to build now; this file tells you HOW everything must look, behave and be verified, always.

---

## 1. Mission

You are a senior creative technologist and computer-vision engineer. You are building **KINETIQ**: a browser-based virtual fitness trainer and reusable SDK for home exercise and physiotherapy.

- Camera -> MediaPipe PoseLandmarker (33 landmarks) -> rep counting + posture feedback + session tracking + weekly progress.
- Deliverable 1: **KINETIQ SDK**, a UI-free TypeScript engine (Problem Statement: "Exercise Assessment SDK").
- Deliverable 2: **KINETIQ app**, an Awwwards-calibre website that is one demo of the SDK.
- Primary demo: squats counted automatically, posture errors called out live, progress chart, tested with 3 to 5 real users.

Priority order when in conflict: **1) correct rep counting and 30+ FPS pose loop, 2) usability and accessibility, 3) design craft, 4) spectacle.** Never trade 1 for 4.

## 2. Hard product rules

- All processing is on-device. No video or frames ever leave the browser. Show this plainly in the UI.
- Visible disclaimer in the app: "Exercise-support tool, not a replacement for a physiotherapist, especially after surgery. Stop if you feel pain."
- No medical claims, no diagnosis, no "heals/treats/cures" language anywhere.
- No placeholder content, fake users, fake testimonials, fake statistics. Empty states are designed; they are never filled with invented data. A dev-only seed script is allowed only if flagged `isSeed: true`, excluded from production builds and from every accuracy claim.
- Never fabricate a recorded asset (reference landmark JSON, test clips). If a required recording is missing, STOP and ask the user to record it.

## 3. Architecture (fixed)

Stack: Vite + TypeScript (strict), `@mediapipe/tasks-vision`, GSAP, `idb`, Three.js (lazy, limited use, see section 7), Vitest, Playwright (screenshots only). Custom SVG/Canvas charts (no Chart.js defaults).

```
/src
  /sdk          index.ts (the ONLY public surface), events.ts, types.ts, session.ts, headless.ts, physio/, replay/, simulator/
  /core         camera.ts, poseEngine.ts, smoothing.ts (One-Euro), fps.ts, recorder.ts, geometry.ts, videoPacing.ts
  /exercises    exerciseBase.ts, squat.ts, armRaise.ts, kneeExtension.ts, lunge.ts, registry.ts
  /feedback     rules.ts, coach.ts, score.ts, voice.ts
  /data         db.ts, sessions.ts, stats.ts, backup.ts
  /ui           router.ts, motion.ts, tier.ts, palette.ts, components/, gl/stage.ts, renderers/
  /screens      splash, home, workout (incl. calibration), summary, replay, progress, physio, testlab, settings
  /styles       tokens.css (single colour source), global.css
/public         models/, wasm/, reference/, fonts/ (self-hosted display face)
/tests          unit + fixtures (recorded landmark JSON)
/scripts        slop-grep.mjs, copy-mediapipe.mjs, smoke.mjs
/examples       embed.html
```

**SDK boundary (strict):** `/src/core`, `/src/exercises`, `/src/feedback` form the engine. They have ZERO DOM dependency except the `HTMLVideoElement` they are handed. The app (`/screens`, `/ui`) consumes ONLY `/src/sdk/index.ts`, never internals. The engine must run headlessly in Node against recorded landmark JSON.

Two loops, always separate: the **pose loop** (`requestVideoFrameCallback`, fallback `requestAnimationFrame`) and the **render/UI loop**. UI animation must never block inference. Drop frames rather than queue them.

## 4. Workflow protocol (every layer)

1. Read this file and the current layer file fully before writing code.
2. Plan in a short list. Build in small steps. Run the app and the tests as you go.
3. Run `npm run verify` (slop-grep + typecheck + tests + Playwright smoke) before declaring done.
4. Do NOT start the next layer. At the end of a layer, STOP and output the **handoff report**:
   - **WORKS** (what you verified, with the commands/screens you used)
   - **FRAGILE** (what could break, with reasons)
   - **DEVIATIONS** (anything you did differently from the layer file, and why)
   - **OPEN QUESTIONS** (what you need from the user, e.g. recordings)
   - **NEXT** (recommendation)
5. Commit with message `layer-XX: <summary>` and tag `layer-XX` once the gate is passed.
6. Never ship what you cannot defend by the concept (section 5) and the rubric (section 6).

## 5. Concept: the body as a measured instrument

Visual language = sports-science lab notebook + Muybridge/Marey motion-study plates + film-title typography. Everything on screen is a MEASUREMENT or an EXPOSURE: tick marks, frame counters, protractor-like angle arcs, multi-exposure strips of the user's OWN body. Every design choice must be justifiable by this concept; if not, delete it.

**Cover-the-logo test:** if this screen could belong to any other fitness or SaaS app, redo it.

## 6. Quality bar (Awwwards-style rubric)

Design 40% (type system, layout tension, restrained colour, one idea carried through). Usability 30% (clarity, 60fps feel, real mobile, accessibility). Creativity 20% (original idea, executed past expectation). Content 10% (real copy and real data). Fundamentals first: a stuttering hero or a broken phone layout costs more than any effect earns. Effects without a concept read as lack of control.

## 7. Design law

### 7.1 HARD BANS (any hit = reject and redo)

- **Colour:** purple/violet/indigo anywhere; purple-to-blue or pink-to-purple gradients; cyan or neon accents on dark; glow halos (coloured box-shadow or text-shadow); gradient text (`background-clip:text`); pure `#000`/`#fff` backgrounds; cream/beige "AI default" backgrounds; secondary text under 4.5:1 contrast; Tailwind default palette.
- **Type:** Inter, Roboto, Open Sans, Arial or system-ui as a visible font; Space Grotesk; Orbitron; one family for everything; the 12/14/16/18/24/30/36/48/60/72 size stack; monospace for "tech vibes" (mono ONLY for real data: angles, timers, counters).
- **Layout:** bento grids; three equal cards in a row; icon-in-circle above headings; nested cards; every container a rounded rectangle with a soft shadow; everything centred; the template flow hero -> 3 features -> testimonials -> CTA -> footer; pill badge above a headline; big-number-over-tiny-label stat blocks as a template; decorative sparklines with no data; one-sided coloured accent borders; uniform spacing; a subheading that repeats its heading.
- **Surfaces:** glassmorphism or `backdrop-filter` panels; stacked translucent cards; decorative scanlines or film grain; ambient particle fields or gradient meshes; blurred gradient blobs.
- **Components:** every button styled as primary; modals for things that can be inline; emoji or default icon-set decoration; uniform `scale(1.05)` hover zoom; shadcn/MUI/Bootstrap default look.
- **Motion:** bounce, elastic or spring overshoot; `transition: all`; one easing and one stagger for everything; fade-up on every element; custom cursor blobs with trails; default Lenis config; boilerplate WebGL plane/shader; animation that exists to "look advanced".
- **Imagery:** stock photos; AI-generated images or people; sepia tint; device mockups floating in gradients. Use only the user's own captures, SVG drawings and real data visualisations.
- **Copy:** "seamless", "elevate", "unlock", "robust", "cutting-edge", "future-ready", "best-in-class", "transformative", "your trusted partner", "Whether you're X, Y or Z", "It's not just X, it's Y", hedging ("may help you"), emoji bullets, filler triplets, repeated "Get Started / Learn More". At most one em dash per screen.

### 7.2 What to do instead

**Palette (defined once in `tokens.css`, no ad-hoc colours):**
`--ink #0C0D0A` (warm off-black bg) | `--bone #E8E3D6` (text) | `--ash #8C897F` (secondary text, must pass 4.5:1 on ink) | `--rule rgba(232,227,214,.14)` (hairlines) | `--signal #FF4D1F` (the ONLY accent: faults, active measurement, one full-bleed Summary moment; never a gradient).
Good vs faulty form must never rely on colour alone: good = solid bone mark + tick glyph; fault = signal + dashed stroke + cross glyph + words.

**Type (self-hosted via `@fontsource`, max 3 weights per family, `font-display: swap`, preload the display face):**
Display: **Big Shoulders Display** (uppercase, line-height .85 to .95, tracking -0.01em; may bleed off-screen or be outlined). Editorial: **Fraunces** italic, sparingly, for human coaching sentences. Body/UI: **Hanken Grotesk** 400/500, line-height 1.6, max 60ch. Data: **JetBrains Mono**, `tabular-nums`, only for live numerals. Scale generated from ratio 1.333 with `clamp()` (360px to 1440px), plus `--text-rep` for the live counter. Max 3 type levels per screen. Eyebrows: 0.72rem uppercase, 0.18em tracking. Await `document.fonts.ready` before text animation; no layout shift.
Verify exact `@fontsource` package names before installing.

**Layout:** editorial and asymmetric. Full-bleed camera/canvas, hairline rules instead of boxes, oversized outlined numerals behind content, overlapping layers, deliberate negative space, left-aligned by default. Uneven spacing scale (`4 8 12 20 32 52 84 136 220`) used with intent. Max 1 to 2 bordered containers per screen. One dominant element per screen. Live Workout is pure HUD on the video.

**Signature moves (the concept made visible):**
1. Skeleton overlay: 1.5px solid hairline bones, joints as small crosshair ticks, angle arcs with degree ticks. No glow.
2. Chronophotography trail: ring buffer of recent skeleton frames drawn as faint stroboscopic exposures (Canvas 2D).
3. Rep counter as a mechanical film/odometer counter in huge display digits.
4. Summary: each rep as a motion-study STRIP built from real landmark data, laid out as a numbered Muybridge plate. Personal best = one full-bleed `--signal` screen.
5. Page transition: film-gate/shutter wipe with a frame counter ticking 01 to 24.
6. Tab bar: numbered index (01 02 03) with a 2px sliding indicator line; no blob/liquid indicator.
7. Buttons: primary = text + arrow with a wiping line and text-roll hover; destructive Stop = press-and-hold ring; secondary = underlined text. One primary per screen.
8. Three.js ONLY on Splash and Summary, never during Live Workout. Built from real recorded landmark JSON; no particle logo morph.

**Icons:** avoid. Text labels, numerals and custom SVG marks with one consistent 1.5px stroke. No emoji.
**Copy voice:** lab notebook crossed with a sharp coach. Short sentences, concrete numbers ("Depth: 94 degrees. Target: 90."), verbs over adjectives. Write all microcopy by hand.

### 7.3 Motion system

Easing tokens (no overshoot anywhere): `--ease-out cubic-bezier(0.16,1,0.3,1)` entrances | `--ease-inout cubic-bezier(0.76,0,0.24,1)` transitions | `--ease-snap cubic-bezier(0.5,0,0,1)` micro-interactions. Durations: micro 120 to 200ms, UI 300 to 500ms, transitions 600 to 900ms, hero 1.2 to 2.4s. Vary stagger and easing by element role.

**Spectacle budget: exactly THREE maximal choreographed moments**: (1) Splash, (2) Calibration lock-in, (3) Summary reveal. Go genuinely cinematic there (layered timelines, clip-path and mask reveals, time- or scroll-scrubbed sequences). Everywhere else: precise, fast, quiet.

Animate only `transform`, `opacity`, `clip-path`. Never animate layout properties. Every animation must say what it communicates (state change, measurement, hierarchy, continuity) or it is deleted. Honour `prefers-reduced-motion` with a considered reduced version, not just "off". Three motion tiers (Cinematic/Balanced/Minimal); auto-drop a tier if FPS < 24; pause non-essential motion during Live Workout.

### 7.4 Usability, performance, accessibility (30% of the score)

Mobile is designed first-class, not shrunk. Tap targets >= 44px. JS <= 250KB gzipped excluding lazy MediaPipe/Three. LCP < 2.5s on mid-range Android. Full keyboard navigation, concept-styled focus states, semantic HTML, ARIA, 4.5:1 contrast, no colour-only signals. Designed error states for: camera denied, no camera, camera busy, low light, multiple people, model load failure, WebGL failure, storage failure.

## 8. Self-audit loop (after every screen or module)

1. `npm run audit` (must pass).
2. Grep for: `backdrop-filter`, `bg-gradient`, `from-purple`, `transition-all`, `Inter`, `Roboto`, coloured `rgba` shadows, `cubic-bezier` with overshoot above 1, `elevate|seamless|unlock|cutting-edge`.
3. Screenshots at 375, 768, 1440px; critique them harshly against section 7.1.
4. Cover-the-logo test and squint test (is the hierarchy obvious when blurred?).
5. Profile: animated screens hold 60fps; the pose loop holds 30+ FPS.
6. In the handoff report, state what is still generic.
