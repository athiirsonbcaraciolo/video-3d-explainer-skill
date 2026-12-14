---
name: video-3d
description: Create faceless explainer videos in true 3D (Three.js + a deterministic HTML-to-video renderer) — the user types a theme, the agent asks the intake questions, shows a visual plan + script for approval, then builds, verifies frame by frame, and delivers the MP4. Default style is 3D low-poly cutaway; pixel-map, paper-collage and cutout styles stay available when the theme fits them better. Use for any "how X is built / how X works" video request.
---

# video-3d — 3D explainer video skill

## Why this skill is strict

v1 of this pipeline produced a 100 s explainer in ~7 h, delivered as "verified", and it was rejected as unwatchable: frozen hook frame, river = flat cyan rectangle, characters never acting, camera flying through hills, floating pipe, turbine = a blue can, keywords out of sync, payoff never happening. The builder's verification had passed all of it.

Two root causes, two mechanisms:

1. **Too slow — because the first look at the scene was after a full render.** A 12 s test render cost ~15 min; a still of the same frame costs ~2 min and would have caught the invisible river, the frozen hook, and the floating pipe in the first hour. Fix: the **stills-first gate** (Stage C).
2. **Buggy delivery — because verification measured numbers, not what a viewer sees.** "Mean pixel diff between frames: 4.45" is satisfied by camera drift alone. Fix: **human-eye checklist on stills and final frames** (Stage F), pixel-diff banned as proof, and the **audit done by a different agent than the builder**.

## Defaults

- **Style: 3D low-poly cutaway** by default. Other styles only when the theme clearly fits them better (see Style router).
- **Duration: ~75 s average**, up or down by theme complexity.
- **Format:** vertical 1080×1920, 30 fps, faceless.
- **Pass criterion:** true 3D objects moving in a continuous world — not flat images sliding. If it would not pass next to the reference videos in the niche, it does not pass.
- **Never post or schedule** a video unless the user explicitly asks. Deliver the MP4 as a test.

## Workflow

### Stage A — Intake (ask, do not guess)

When the user types only a theme, ask before anything else, in one short message:

1. **Audience** — who is this for?
2. **Goal** — teach, sell, or entertain? What should the viewer do/think after?
3. **Hook** — propose 2–3 hook angles; let the user pick or invent one.
4. **Duration** — default ~75 s; confirm if the theme needs more/less.
5. **CTA** — call to action / open loop for the next episode?

Also confirm style and destination when unclear.

### Stage B — Brief (stop & wait for approval)

**Never write scene code before the brief is approved** (unless the user says "skip brief"). The brief contains:

1. The full narration script, verbatim, with facts checked — never invent numbers.
2. The visual plan beat by beat: what 3D world, what objects appear when, camera route (establishing → approach → hero detail → payoff), hook frame described in words.
3. The style choice and why it fits this theme.
4. Keyword captions (one giant word/phrase per beat) and the endcard open loop.
5. A **timing sheet**: every beat with start/end, every keyword with its exact transcript word time, and which shot shows it. The timing sheet is the contract — shot changes follow word times, never the reverse.
6. A **beat sheet**: for each shot, WHAT happens, WHY it happens, and WHAT THE VIEWER UNDERSTANDS. Story first, objects second.

Wait for approval or edits. A script change after approval restarts the brief.

### Stage C — Stills-first gate

**No video render of any length may start until the stills gate passes.**

1. Build the full scene code (world + camera + characters + keywords) with narration audio and word timings wired in.
2. Render **one still per beat, minimum 5**: hook (t≈2 s), one mid-beat, the hero/mechanism beat, the payoff beat, the endcard. Use the same deterministic `renderAt(t)` as the video — never a hand-drawn mockup.
3. **Read every still with human eyes** against the QA checklist. Fix scene code, re-render only the affected still.
4. Show the stills to the user when the brief promised a new look (new style/world/series). For routine videos in a proven world, the builder's own stills check is enough — but stills are saved and attached to delivery.
5. **Stop rule:** if the same still fails 3 fix rounds, stop and rethink the shot. Do not keep patching the same frame.
6. **Scene fiscal gate:** before any segment render, run the scene fiscal (`fiscal/`, design in `docs/scene-fiscal.md`) over the full timeline. Register every part with a proxy (OBB/capsule/sphere), role and assembly; load the style pack; declare exceptions only as pair + time window + max depth + reason. Exit ≠ 0 (a real ERROR episode: collision, spawn-inside, text/label overlap, subject out of frame, camera inside a structure, birth out of sync with the spoken word) blocks rendering exactly like a failed still. Warnings (near-miss clearance) are read and either fixed or consciously accepted. A part without a proxy is a coverage error, never silence. The fiscal proves absence of known geometric/screen defects in seconds; it never replaces the human-eye stills gate — story logic, appeal and taste are still judged by eyes.

### Stage D — Build (deterministic true 3D, from a library)

**Rule 0: build from an asset library. Never hand-model a character, water, or camera rig from scratch per video.** The failed v1 hand-built everything in one 537-line file: single-segment legs with no knees, a river of flat boxes, 16 hand-typed camera keyframes. All three were the failure.

- **One continuous 3D world, dolly camera.** The camera moves through ONE world — never static slides.
- **True 3D, not flat.** Meshes with volume, shading, depth. Characters with articulated joints and real walk cycles. Forbidden: a flat PNG sliding/bobbing and calling it walking; a flat coloured plane as water, ground, or sky-filler.
- **Deterministic time:** render from timeline time only. `renderAt(t)` is a pure function of `t`. Forbidden in the render path: `requestAnimationFrame` as source of truth, `Date.now()`, `performance.now()`, `Math.random()`, `+=` state accumulation. Vendor Three.js locally — never a CDN at render time.
- **Ground everything:** every ground-resting mesh goes through `groundObject()` (bounding-box `min.y` flush to surface); everything on top of something goes through `stackOnTop()` (parent `max.y` + gap). Hand-setting `position.y` to eyeball a placement is banned. Every character/prop gets a contact/blob shadow so nothing floats. No pure primary colours.
- **Modular split:** scene file over ~260 lines splits into shell + `world.js` + `camera.js`.
- **Build with the speech:** each spoken phrase makes its element appear/act exactly on its word timing. Use real word-level transcript timings, never estimated ones.
- **No static holds, ever:** every shot creeps (slow push-in); every character has an always-on idle layer — breathing, blinking, sway — even when "standing still". Any ≥12 identical frames in the final MP4 is a defect.
- **Audio:** narration only (or a quiet ducked music bed), loudnorm to −14 LUFS.

### Stage E — Segment test renders (in this order, with stop rules)

After the stills gate passes, render in segments — never a full render first:

1. **Hook segment (0–12 s) only.** Check against the stills-gate frames.
2. **One hero/mechanism segment** (~15 s, the most complex beat). If the mechanism is unreadable here, it will be unreadable in the final.
3. **Full render, chunked and resumable** (e.g. 20 s chunks, concatenated losslessly). Single full renders get killed by restarts and lose everything; chunking is mandatory.
4. **Stop rule:** max 2 re-renders per segment. On the third failure, change the approach (simpler model, closer camera, different shot).

### Stage F — Visual QA (human eye; audit separate from build)

**Pixel-diff is NOT proof.** It may only confirm the camera moved.

1. Renderer lint/check: 0 errors. Scene fiscal re-run on the final timeline: 0 ERROR episodes.
2. Extract frames from the FINAL assembled MP4 — one per beat plus 1-second pairs at the hero beat — and **read them with human eyes** against the checklist in `docs/qa-checklist.md`. Any fail blocks delivery.
3. **Independent audit:** the builder never delivers its own verification as the final word. A different agent (or person) audits the final MP4 frame by frame and writes the defect list. Breaking defect → fix and re-render the affected chunk only, then re-audit that chunk.
4. Report defects honestly in the delivery message, including what is still weakest.

### Stage G — Deliver

MP4 + duration + the stills-gate frames + honest verdict. Never post/schedule without being asked.

## Asset library — build once, reuse

| Module | Spec |
|---|---|
| **Character rig** | Humanoid, hip → thigh → knee → shin → ankle → foot; walk = thighs counter-phase, knee bends with phase lead, ankles counter-rotated so feet stay flat, hips bob twice per stride, torso counter-yaws; always-on breathing + blinking. Or a rigged GLB driven by `mixer.setTime(t)`. |
| **Water** | Displaced-vertex plane (sine waves + flow direction + foam/flow lines), never a flat coloured box. Fill level animated by one `level(t)` function; verify the rise between two stills 3 s apart. |
| **Camera rig** | CatmullRom rail with paired target rail; FOV 40–45°; every control point clear of tall structures; shot progression establishing → approach → hero close-up → pull-back to resting frame (= endcard background). Validate the rail against terrain height at every key. |
| **Grounding/lighting** | `groundObject()`, `stackOnTop()`, snap-to-grid, contact shadows; fixed palette tokens per style (never raw primaries). |
| **Machinery** | Rounded-box hard surface, weight (hip dip on plant), emissive accents, lathe/extrude profiles for pipes (never a bare floating cylinder), visible moving parts with scale contrast, dedicated close-up shot. |
| **Timing/subtitles** | Single transcript source; `wordStart()` for keyword times; subtitle renderer with verbatim audit (build fails on word mismatch). |

## Style router (load exactly one per video)

| Style | Use when | Key rules |
|---|---|---|
| **3d-low-poly** (default) | Almost everything. "How X is built / works" | One fixed 3/4 cutaway maquette OR one continuous world; build-by-addition; problem → solution chain; kinetic keyword per beat; character in coloured clothes doing actions; water = displaced plane; machinery outlined, close-up shot. |
| **pixel-map** | Map-based worlds, follower-city series | One dense pixel-art map; camera zooms to each region as it is named; elements appear on their word; in-world labels. Never open on an empty map. |
| **paper-collage** | Abstract "how does X work" | Torn-paper strips, paper cards, rotated word chips, slow push-in. Label AI-generated demo imagery. |
| **paper-cutout** | Local-business ads | Paper-texture 2D animation hook, then a dry cut to real footage. Live-action part cannot be faked. |

## Retention rules (non-negotiable)

- **Hook in the first 3 seconds:** a question + a threat/promise, rich frame already on screen. No logo intro, no empty frame, no slow setup.
- **Build with the speech:** something new appears every few seconds, exactly on the spoken word.
- **Problem → solution chain:** every beat ends with a "but…" the next beat solves. Give the video an enemy and stakes.
- **Pattern interrupt every 3–5 s:** new angle, zoom, cut on action at highest speed. Nothing sits still longer than that.
- **Never let motion stop:** perpetual loops + secondary motion at a different speed from the foreground.
- **Second person, fast narration:** "you dig, you pour". Short sentences.
- **End with an open loop:** a specific next-episode question.

## Facts & honesty

- Verify every number before writing the script. Never invent stats, prices, or credentials.
- Label AI-generated images/footage on screen when used.
- Report defects honestly at delivery. A sub-agent's "verified" claim is not proof — read the frames yourself. **The builder never audits its own final video.**
- Keep project notes honest: record what the audit actually found, not what the builder hoped.

## Render budget discipline

- Complexity, not duration, is the cost driver. Halve mesh count / drop fog / tighten the frame before adding minutes.
- Complexity budget per scene: ≤ ~120 meshes in frame at once; reuse geometries/materials; instancing for >20 identical props; one hero mechanism per beat, not three.
- Render in chunks from the start; keep caches in the project workspace, never in a small tmpfs.
