# Scene fiscal — design, contract and quality gates

The fiscal is this skill's scene inspector: it runs **before** rendering, in
Node, with no browser and no GPU, over the deterministic `renderAt(t)`
timeline. It exists for fast iteration — a dumb defect (machine inside a
wall, foot inside a bed) pointed out with frame numbers and a correction in
metres, before spending 1–2 hours rendering — without the hundreds of
assembly-noise errors that naive pairwise scene checks generate. Collision
is the core in **every** style; style packs add their own world on top.

Code: [`../fiscal/`](../fiscal/) (`geometry.js`, `fiscal.js`, `packs.js`,
`quality.js`, `adapter-three.js`, `cli.js`, tests in `fiscal/test/`).

## 1. Scene contract

One source of truth per scene, in metres, from which mesh, animation and
fiscal all read the same numbers. Each part declares: a stable `id`, an
`assembly` (character, teddy, room, machine), a `role`, a `proxy`, and how
its pose varies with `t`.

Roles: `actor`, `prop`, `machine` (script-moved); `structure`, `scenery`,
`support`, `mounted` (static); `soft-cover` (blanket/soft volume, own rule);
`decor` (never collides); `sensor` (reserved). Material: `hard` tolerates
1 cm of penetration, `soft` tolerates 3 cm (plush compresses; the real
defective hug that motivated this was 12 cm).

Proxies: `obb` (oriented box — machine, wall, block, furniture), `capsule`
(segment + radius — torso, thigh, shin, arm), `sphere` (head, foot, plush).
A proxy is born from the contract with an explicit margin over the mesh; an
actor/scenery part **without a proxy is a coverage error** in the report,
never silence (that is how a headboard and a teddy once escaped validation).

```js
const { createFiscal, packs } = require("./fiscal");
const f = createFiscal({ fps: 30, duration: 75, cuts: [12.0, 31.5] });
packs.comoConstroi(f);
f.addPart({ id: "wall", assembly: "site", role: "structure",
            proxy: { type: "obb", half: [4, 1.5, 0.15] },
            pose: { center: [0, 1.5, -3] } });
f.addPart({ id: "excavator", assembly: "machine", role: "machine",
            proxy: { type: "obb", half: [0.7, 0.6, 0.9] },
            poseAt: (t) => ({ center: [x(t), 0.6, -0.6], yaw: yaw(t) }) });
const r = f.run();
console.log(f.format(r));
process.exit(r.ok ? 0 : 1);
```

Existing Three.js scene: `fiscal/adapter-three.js` registers named meshes
(`addMesh` reads bounding box + world matrix; `addCapsule`/`addSphere` for
character segments), calling `updateScene(t)` once per sample.

## 2. Pair matrix (the anti-noise)

- actor/prop/machine × structure/support/scenery/mounted/prop/actor/machine
  of a **different** assembly → **error** if penetration exceeds the material
  tolerance.
- structure × structure (different assemblies) → checked **once** (static),
  not per sample. Machine × wall can never stay invisible.
- **Same assembly → not tested** (kills the hundreds of joint-vs-torso and
  plush-vs-plush false positives), except pairs declared with `addSelfCheck`
  (hand × head, foot × leg).
- `decor`, `sensor`, `soft-cover` stay out of hard collision (the blanket
  has its own edge-exit guard).
- Contact ≠ collision: touch within tolerance is valid (foot on floor,
  machine parked against a wall). Clearance below a declared minimum becomes
  a **near-miss warning**, separate from clash (construction pack: machine ×
  structure minimum 2 cm by default).
- A part that appears already penetrating = `spawn-inside` rule (a block born
  inside a wall, a building born inside another building).

## 3. Declared exceptions (never per-part)

```js
f.addException({ pair: ["window", "wall"], kind: "mount",
                 maxDepth: 0.03, window: [0, 75],
                 reason: "window embedded in the wall" });
```

Scope = pair + time window + max depth + reason. The part keeps being tested
against everything else — the opposite of a per-object `allowOverlap` flag.
An exception that is never used, or is exceeded, becomes a note in the
report (an expired exception must not become permanent blindness).

## 4. Geometry and sampling

- Hand-written narrow phase, zero dependencies: OBB×OBB via SAT (15 axes),
  capsule/sphere × OBB via **signed** distance (a centre inside the box does
  not saturate — the correction in metres stays right in the grave case),
  capsule×capsule via segment×segment. Broadphase by bounding sphere; a
  spatial hash only if part count grows (pixel-map with hundreds of sprites).
- Sampling: every render frame (30 fps × 75 s = 2,251 samples) plus
  **adaptive subdivision** wherever any proxy point moves more than 2 cm
  between samples (a practical swept envelope: catches a thin wall crossed
  between frames), breaking at declared `cuts` (never sweep across a
  cut/teleport).
- Static × static once; invisible parts out of the test; poses cached per
  (part, t). Measured: a 75 s construction scene, 16 parts, ~135k pairs in
  seconds. That number, against a 65–110 minute render, is the whole point.

## 5. Screen, camera and story guards

- **Screen** (`addScreenBox`, normalized 0–1 rects): text × subject,
  label × building (pixel-map), text × text, layer × data (Vox/paper),
  safe area, out of frame, WCAG contrast (4.5:1 text, 3:1 large text).
- **Sync** (`addSyncCheck`): element birth vs. the spoken word's time
  (default tolerance 80 ms) — "builds along with the narration".
- **Camera** (`setCamera`): target in frame with margin (NDC), camera not
  inside/glued to a structure.
- **Guards** (`addGuard`, additive, never replacing collision): support
  (sinking/floating over a surface), blanket (exit only over the edge), face
  to camera, still yaw / turn rhythm, planted foot without sliding.
  Ready-made packs in `fiscal/packs.js`.

## 6. Style packs

Collision is core in all of them; the pack adds that style's world:

- **How it's built / how it works** (`packs.comoConstroi`): minimum
  machine × structure clearance, spawn-inside, support on slab, assembly
  sequence (a new part is never born inside an existing one — core rule).
- **Character**: per-segment capsules, blanket, support, face to camera,
  seated yaw, planted foot. Episode story guards enter as their own layer,
  not core.
- **Pixel-map** (`packs.pixelMap`): label × building, birth sync with the
  narration, zoom target in frame (camera).
- **Vox/paper** (`packs.voxPaper`): layer × data, text × text, safe area,
  contrast.

## 7. Report

Episodes merged by (rule, pair, severity) with gap ≤ 2.5 frames: start–end
frames, max penetration, worst frame, message and suggested correction in
metres ("move 'mixer' +0.340 m in z"). Ordered by severity and depth.
Markdown output (`f.format(r)`) and JSON (`cli.js scene.js --json`).
Non-zero exit only on an ERROR episode — warnings and notes never fail.
False-positive budget: **zero episodes on a good scene** (demonstrated in
the tests and the clean example), against the hundreds a naive check emits.

## 8. What the fiscal guarantees — and what it does not

**Guarantees** (before render, in seconds): nothing inside anything beyond
the declared tolerance, nothing born inside another part, text not covering
the subject / label not covering a building, subject in frame, camera out
of the wall, birth synced to the word, support without sinking/floating,
blanket exit over the edge, face toward camera in the declared window,
missing proxies reported.

**Does not guarantee**: story logic/cause (a mixer on top of a wall passes
collision if it does not penetrate — a human-approved beat sheet stays
mandatory), semantic reading (teddy vs. dog, fear vs. pain), character
appeal/charm, meaning-level sync with narration, payoff satisfaction,
retention, taste. The fiscal proves absence of known defects, never
presence of quality.

Companion gates: stills-first approved by eye at 360 px before any long
render; frame 0 = hook already moving; payoff in the same framing as the
"before"; one hero per frame; character silhouette readable in black at
360 px; face ≥110 px when expression matters; house light preset
(`fiscal/quality.js`); auditor different from builder. Post-render:
renderer check + ffmpeg QC (`quality.mediaQcCommands`:
blackdetect/freezedetect/loudnorm/ffprobe).

## 9. Known v1 limits

- Proxy ≠ mesh: L-shapes, irregular terrain and complex machines want a
  composite proxy (2–3 boxes/capsules) or, one day, a mesh-BVH narrow phase
  behind the same pair matrix.
- Capsule×OBB minimises distance along the axis (sampling + refinement):
  typical error <1 mm, not closed-form.
- OBB×OBB separation is the largest SAT gap (standard approximation): good
  for near-miss, not exact Euclidean distance between boxes.
- Screen checks use declared/projected rects, not pixels: contrast is the
  declared colour, not the real background sampled under moving text.
- No deformable-mesh/skinning reading: a character is per-segment capsules
  declared in the contract.
