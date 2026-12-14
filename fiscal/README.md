# fiscal — pre-render scene inspector

A geometric / on-screen validator that runs **before** rendering, in plain
Node.js with zero dependencies, no browser and no GPU. It sweeps the whole
deterministic timeline and reports dumb defects with frame numbers and a
correction in metres — a machine inside a wall, a foot inside a bed, a label
covering a building, text covering a face — in seconds instead of after a
1–2 hour render.

Design notes: [`../docs/scene-fiscal.md`](../docs/scene-fiscal.md).

## Run it

```bash
node --test fiscal/test/fiscal.test.js                          # 17 known-answer tests
node fiscal/cli.js fiscal/examples/cena-maquina.js              # fails: mixer inside the wall
FISCAL_EXEMPLO=limpo node fiscal/cli.js fiscal/examples/cena-maquina.js  # passes
node fiscal/cli.js <your-scene.js> --json
```

Exit `0` = approved, `1` = a real error episode, `2` = usage error.
Warnings never fail the gate.

Example failure output:

```text
ERRO  ep-01 [collision] frames 89–180 (t=2.97–6.00s): betoneira × muro: penetração 340 mm
       correção: mover "betoneira" +0.340 m em z (ou atrasar/adiantar o beat)
```

## API in 30 seconds

```js
const { createFiscal, packs, quality, createThreeAdapter } = require("./fiscal");
const f = createFiscal({ fps: 30, duration: 75, cuts: [12, 31.5] });
packs.comoConstroi(f); // style pack: comoConstroi | pixelMap | voxPaper | character guards
f.addPart({ id, assembly, role, proxy, pose /* or poseAt(t) */, visibleAt, material });
f.addException({ pair, kind, maxDepth, window, reason }); // scoped, never per-part
f.addScreenBox({ id, role: "text|subject|label|building|data|layer", rect /* or rectAt(t) */ });
f.addSyncCheck({ id, visibleFrom, wordTime });
f.setCamera({ pose /* or poseAt(t) */, targets: [{ id, margin }] });
f.addGuard(packs.coverGuard({ pointAt, boxAt, pair }));
const r = f.run();
console.log(f.format(r));
process.exit(r.ok ? 0 : 1);
```

Roles: `actor prop machine structure scenery support mounted soft-cover
decor sensor`. Proxies: `obb` (half extents), `capsule` (a/b/r), `sphere` (r).
Parts of the same assembly are not tested against each other (that is what
kills the hundreds of joint/assembly false positives other scene checks
produce); a part with no proxy is a coverage error, never silence.

## Files

- `geometry.js` — OBB/SAT, capsule/sphere with signed distance
- `fiscal.js` — scene contract, pair matrix, adaptive sampling, episodes
- `packs.js` — per-style rule packs + story guards (support, blanket exit,
  face-to-camera, seated yaw, planted foot)
- `quality.js` — house light preset, value separation, ffmpeg QC commands
- `adapter-three.js` — registers named Three.js meshes as parts
- `examples/cena-maquina.js` — machine × wall, dirty and clean variants
- `test/fiscal.test.js` — known-answer fixtures from real rejected videos

## What it guarantees — and what it does not

Guarantees (before render, in seconds): nothing inside anything beyond the
declared tolerance, nothing spawning inside another part, text not covering
the subject, labels not covering buildings, subject in frame, camera not
inside a wall, elements born in sync with the spoken word, support without
sinking/floating, blanket exit only over the edge, face toward camera in the
declared window, missing proxies reported.

Does **not** guarantee story logic, semantic reading, character appeal,
retention or taste. It proves absence of known defects, never presence of
quality — the stills-first human-eye gate in [`../SKILL.md`](../SKILL.md)
still applies.

---

## 🇧🇷 Em português

Validador geométrico/de tela pré-render: colisão em todos os estilos
(máquina dentro do muro, pé dentro da cama), sem o ruído de centenas de
erros de montagem. Node puro, sem dependência, sem browser/GPU.

```bash
node --test fiscal/test/fiscal.test.js        # 17 testes de resposta conhecida
node fiscal/cli.js fiscal/examples/cena-maquina.js            # reprova (máquina no muro)
FISCAL_EXEMPLO=limpo node fiscal/cli.js fiscal/examples/cena-maquina.js  # aprova
node fiscal/cli.js <sua-cena.js> --json
```

Exit 0 = aprovado, 1 = erro real, 2 = uso errado. Aviso não reprova.
Desenho completo em [`../docs/scene-fiscal.md`](../docs/scene-fiscal.md).
