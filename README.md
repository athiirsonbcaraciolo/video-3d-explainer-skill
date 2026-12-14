# video-3d-explainer-skill

An agent skill for producing **faceless 3D explainer videos** — the "how X is built / how X works" format — with true 3D scenes (Three.js), deterministic rendering, and quality gates that catch defects *before* an expensive render.

Built from real production failures: a 100-second explainer that took ~7 hours and was rejected as unwatchable, then rebuilt around mechanisms instead of advice. Every rule in this repo exists because breaking it shipped a visible bug.

🇧🇷 [Leia em português](README.pt-BR.md)

## Why this exists

AI agents are good at writing scene code and bad at knowing whether the result *looks right*. The two failure modes this skill fixes:

1. **Slow iteration** — the first time anyone looks at the scene is after a full render. A 12-second test render can cost 15 minutes; a still frame of the same moment costs ~2 minutes and catches the same bugs.
2. **Fake verification** — "motion confirmed: mean pixel diff 4.45" is satisfied by camera drift alone while the character stands frozen. Numbers are not proof; eyes are.

## The pipeline

| Stage | What happens | Gate |
|---|---|---|
| A. Intake | Audience, goal, hook, duration, CTA — asked, not guessed | — |
| B. Brief | Full script + beat-by-beat visual plan + timing sheet | Human approval before any scene code |
| C. Stills-first | One still per beat (min. 5), read with human eyes; scene fiscal sweeps the timeline for collisions/framing | **No video render until stills + fiscal pass** |
| D. Build | One continuous 3D world, deterministic `renderAt(t)`, grounded objects, articulated characters | Asset library, never hand-model per video |
| E. Segment renders | Hook segment → hero segment → full render in resumable chunks | Max 2 re-renders per segment, then rethink |
| F. Visual QA | Frames from the final MP4 checked against a human-eye checklist | **Auditor ≠ builder** |
| G. Deliver | MP4 + stills + honest defect report | Never post without being asked |

## Core rules

- **True 3D, not flat images sliding.** A PNG bobbing across the screen is not walking. Characters have articulated joints and real walk cycles.
- **Deterministic time.** Every frame is a pure function of `t`. No `Date.now()`, no `Math.random()` in the render path, no accumulated state. Any frame can be re-rendered exactly.
- **Ground everything.** Objects are placed by bounding-box math (`groundObject`, `stackOnTop`), never by eyeballing `position.y`. Eyeballing is how pipes end up floating in mid-air.
- **Build with the speech.** Each element appears/acts on its spoken word, using real word-level transcript timings — never estimated ones.
- **Story before objects.** Every object needs a reason to be there and a cause that puts it there. A truck pouring concrete sits on the ground beside the formwork, never on top of a growing wall.
- **The payoff is shown, not claimed.** If the script says "the city lights up", the frame shows a city actually lighting up — staged as its own shot with a visible before/after.
- **Pixel-diff is not verification.** It proves the camera moved. Nothing else.

## What's in here

- [`SKILL.md`](SKILL.md) — the skill itself, ready to drop into an agent's skills folder
- [`docs/workflow.md`](docs/workflow.md) — the 7 stages in detail, with stop rules
- [`docs/qa-checklist.md`](docs/qa-checklist.md) — the human-eye checklist for stills and final frames
- [`docs/lessons-learned.md`](docs/lessons-learned.md) — the failure log behind every rule
- [`templates/beat-sheet.md`](templates/beat-sheet.md) — per-shot WHAT / WHY / WHAT THE VIEWER UNDERSTANDS
- [`templates/timing-sheet.md`](templates/timing-sheet.md) — beats, keyword word-times, and shots as one contract
- [`examples/hydroelectric-plant-beat-sheet.md`](examples/hydroelectric-plant-beat-sheet.md) — a filled-in beat sheet, including what the rejected first version got wrong
- [`fiscal/`](fiscal/README.md) — **scene fiscal**: zero-dependency Node validator that sweeps the timeline before rendering and reports collisions (machine inside a wall, foot inside a bed), spawn-inside, text/label overlap, framing and narration-sync defects with frame numbers and corrections in metres; 17 known-answer tests
- [`docs/scene-fiscal.md`](docs/scene-fiscal.md) — fiscal design: scene contract, anti-noise pair matrix, scoped exceptions, adaptive sampling, style packs, known limits

## Usage

Copy `SKILL.md` into your agent's skills directory (Claude Code, or any agent that reads Markdown skills), then ask for a video by theme. The skill drives intake, brief approval, the stills gate, build, QA, and delivery.

Rendering stack assumed: Three.js for scenes, HyperFrames (or any deterministic HTML-to-video renderer) for output, a word-level transcriber (e.g. Parakeet) for narration timings, FFmpeg for assembly. The rules port to Remotion and similar renderers; the gates matter more than the stack.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Defect reports with frames are gold: a still that shows the bug beats a paragraph describing it.

## License

[MIT](LICENSE)
