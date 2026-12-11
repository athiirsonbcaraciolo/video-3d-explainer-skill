# Workflow — the 7 stages in detail

## Stage A — Intake
Ask, don't guess: audience, goal, hook (propose 2–3 angles), duration
(default ~75 s), CTA/open loop. One short message, not one question at a
time. Confirm style and destination when unclear.

## Stage B — Brief (approval gate)
No scene code before approval. The brief is: verbatim script with checked
facts, beat-by-beat visual plan, style choice + why, keyword captions,
timing sheet, beat sheet. A script change after approval restarts the brief.

Why: scene code is the expensive part. Every decision that can be made in
text must be made in text.

## Stage C — Stills-first gate
Build the full scene, render ≥5 stills (hook, mid-beat, hero, payoff,
endcard) with the same deterministic `renderAt(t)` used for video, read
them with human eyes against `qa-checklist.md`, fix, re-render only the
affected still.

Stop rule: same still failing 3 fix rounds → rethink the shot, don't keep
patching.

Why: a still costs ~2 min; a 12 s test render can cost ~15 min. The still
catches invisible subjects, frozen hooks, floating objects, unreadable
mechanisms — most breaking defects are visible in a single frame.

## Stage D — Build
One continuous 3D world from an asset library. Deterministic time
(`renderAt(t)` pure), grounded placement by bounding-box math, articulated
characters with idle layers, elements appearing on their spoken word,
modular files. See SKILL.md Stage D for the full rule set.

## Stage E — Segment renders
Hook segment (0–12 s) → hero segment (~15 s) → full render in resumable
chunks (e.g. 20 s). Max 2 re-renders per segment; third failure means
change the approach.

Why: full renders are long and fragile. Segments fail cheap; chunks
survive restarts.

## Stage F — Visual QA + independent audit
Frames from the final MP4 (not test renders) against the checklist.
Auditor ≠ builder. Breaking defect → fix + re-render affected chunk +
re-audit that chunk.

## Stage G — Deliver
MP4, duration, stills-gate frames, honest verdict including the weakest
part. Never post/schedule unless explicitly asked.

## Time budget (software rendering, no GPU)
Complexity drives cost, not duration. At ~200 meshes a 75–90 s video can
cost 65–110 min per full render pass; the gates exist so those passes are
rare. Realistic totals: ~4–6 h for the first video in a new world,
~3–4 h once the asset library exists. Halve mesh count / drop fog /
tighten the frame before adding minutes.
