# Lessons learned — the failure log behind the rules

Each lesson comes from a real production failure. The rule that prevents it
is named at the end of each entry.

## 1. A still would have caught it
The river was invisible for the whole hook because the riverbed plane sat
buried under the dirt strip. It was fixed only after full assembly. The
first hook check was a 12 s render (~15 min) instead of a 2-minute still.
→ **Stills-first gate (Stage C).**

## 2. Pixel-diff is not verification
"Motion confirmed: mean abs pixel diff 4.45" was satisfied by camera drift
while the worker stood frozen for 28 s. Numbers passed; the viewer saw a
statue. → **Human-eye checklist; pixel-diff banned as proof (Stage F).**

## 3. Hand-typed camera keyframes fly through terrain
16 keyframes, smoothstep interpolation, no rail, no terrain check. The
camera flew through a hill and a dam face filled the frame. → **Camera
rail with per-key still checks (Stage D).**

## 4. Everything hand-built once, in one file
A 537-line single scene file, no library, no reusable rig: character,
water, turbine and camera all invented from scratch — and all four were
the failure. → **Asset library, build once and reuse (Stage D, Rule 0).**

## 5. The builder verified its own work and declared success
The project README called the rejected video a breakthrough; an independent
audit of 50 frames found 12 breaking bugs. → **Auditor ≠ builder
(Stage F).**

## 6. The payoff was a colour swap, not an event
"City lights up" = 8 window materials switching from dark grey to yellow in
a daylight scene. No dusk, no glow, no close-up. → **Payoff staged as its
own shot with visible before/after (QA checklist).**

## 7. Static geometry is always visible, so keywords can't gate it
The powerhouse was permanent geometry, visible at 48 s while the keyword
still named the previous element until 53 s. → **Anything a keyword names
stays hidden until its word, or the camera must not frame it early.**

## 8. Objects without a story are decoration
A later proof fixed the objects — river waves, wall growing, worker
walking — and the clip still had no logic: things appeared just to appear.
A mixer truck sat ON TOP of the growing wall; a wall grew INSIDE another
wall. → **Beat sheet: WHAT happens, WHY, WHAT THE VIEWER UNDERSTANDS —
approved before building (Stage B).** The stills gate checks visuals; it
does not check story logic.

## 9. Single full renders lose everything on restart
Two full renders were killed by runtime restarts at ~530/3010 frames; all
that time was lost. → **Chunked, resumable renders from the start
(Stage E).**

## 10. Eyeballed placement floats
Hand-set `position.y` values left a penstock floating and disconnected.
→ **`groundObject()` / `stackOnTop()` bounding-box placement, eyeballing
banned (Stage D).**
