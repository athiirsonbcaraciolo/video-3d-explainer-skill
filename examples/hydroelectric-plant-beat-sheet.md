# Worked example — "How a hydroelectric plant works" (75 s)

A filled-in beat sheet, using [`templates/beat-sheet.md`](../templates/beat-sheet.md).
This theme is the one that produced this skill's hardest lesson: the first
version animated every object correctly and still failed, because objects
appeared without a cause. The sheet below is the corrected story logic —
every row answers *who or what put this here, and why now*.

**Intake (Stage A):** general audience, goal = understand where the
electricity actually comes from, hook = "a river, stopped by a wall, lights
a city", 75 s, CTA = follow for the next build.

| # | Time | WHAT happens | WHY it happens (cause) | WHAT THE VIEWER UNDERSTANDS |
|---|---|---|---|---|
| 1 | 0–3 s | Hook: river running between two hills, a concrete wall already rising across it, water climbing behind it | The wall is being built to stop the river — construction is mid-action, not starting from zero | Something is being built to hold this river back |
| 2 | 3–12 s | Excavators cut a flat bench into each hillside; trucks haul the spoil away along a dirt road | The dam needs solid rock to anchor into, so loose soil is removed first | The hills are prepared before anything is poured |
| 3 | 12–24 s | Formwork panels go up in lifts; a mixer truck parked **on the ground beside** the formwork pours concrete into it, lift by lift | Concrete is placed in layers so each one cures; the truck pours from beside, never from on top of the growing wall | The wall grows in stages, and every machine has a plausible place to stand |
| 4 | 24–34 s | Gates close; the reservoir level visibly rises between shots, drowning the old riverbed upstream | With the wall finished and gates shut, the river has nowhere to go but up | Stored water = stored energy |
| 5 | 34–46 s | Cutaway: a penstock pipe runs **through** the dam (both ends joined and visible) down to a turbine hall at the base | Water must travel from the high reservoir to the low turbine through a sealed path | Height difference is what makes the water push |
| 6 | 46–58 s | Gates open a crack; water jets through the penstock, the turbine spins, the generator shaft above it spins with it | Pressurised water hitting the blades is the only thing turning the shaft — cause and effect in one shot | Falling water becomes rotation |
| 7 | 58–68 s | Transmission towers step away from the plant toward a small town; lines connect tower to tower | The electricity has to travel; each tower exists because the previous span ends | Power leaves the plant along a visible path |
| 8 | 68–75 s | Payoff: dusk falls, the town's windows and streetlights actually switch on against the dark sky, turbine still turning in the foreground | The chain river → wall → pipe → turbine → line ends in light, shown as an event with a before/after | The stopped river is now lighting the town |

## What the rejected version got wrong (and this sheet prevents)

- **Objects without causes.** Turbines, pipes and towers faded in because
  the script mentioned them. Fix: rows 2–3 exist only to give the dam a
  construction cause before it is allowed to hold water.
- **Impossible placement.** A mixer truck sat on top of the growing wall.
  Fix: row 3 puts it on the ground beside the formwork, pouring in.
- **Payoff claimed, not shown.** The narration said "the city lights up"
  over pale squares in daylight. Fix: row 8 stages dusk first, then the
  lights switch on — visible in a single still.
- **Flat water.** The reservoir was a blue rectangle. Fix: row 4 requires
  the level to rise measurably between two frames 3 s apart
  (see the water section of [`docs/qa-checklist.md`](../docs/qa-checklist.md)).

## Stills gate for this sheet (Stage C)

Minimum five stills before any render: hook (row 1), pour (row 3),
reservoir rising (row 4), turbine cutaway (row 6), payoff at dusk (row 8).
Each still must pass the QA checklist on its own — if the turbine reads as
a "grey box" in a still, it fails before a single frame is rendered.
