"use strict";
/**
 * Fixture de respostas conhecidas (3dviz-pro-max): cada caso tem veredito
 * sabido. Rodar: node --test fiscal/test/
 */
const { test } = require("node:test");
const assert = require("node:assert");
const { createFiscal, packs, quality } = require("../index");

const box = (id, assembly, role, half, center, extra = {}) => ({
  id, assembly, role, proxy: { type: "obb", half }, pose: { center }, ...extra,
});

test("máquina dentro do muro reprova, com correção em metros", () => {
  const f = createFiscal({ fps: 30, duration: 4 });
  packs.comoConstroi(f);
  f.addPart(box("muro", "obra", "structure", [3, 1.2, 0.15], [0, 1.2, -2]));
  f.addPart({
    id: "betoneira", assembly: "maquina", role: "machine",
    proxy: { type: "obb", half: [0.55, 0.45, 0.55] },
    poseAt: (t) => ({ center: [0, 0.45, -0.5 - t * 0.4] }),
  });
  const r = f.run();
  assert.equal(r.ok, false);
  const ep = r.errors.find((e) => e.pair.includes("betoneira") && e.pair.includes("muro"));
  assert.ok(ep, "episódio máquina×muro existe");
  assert.ok(ep.maxPenetration > 0.05, `penetração real: ${ep.maxPenetration}`);
  assert.match(ep.correction, /mover "betoneira"/);
  assert.ok(ep.frameEnd > ep.frameStart, "episódio com faixa de frames");
});

test("cena limpa equivalente aprova, exit ok, zero episódios", () => {
  const f = createFiscal({ fps: 30, duration: 4 });
  packs.comoConstroi(f);
  f.addPart(box("muro", "obra", "structure", [3, 1.2, 0.15], [0, 1.2, -2]));
  f.addPart({
    id: "betoneira", assembly: "maquina", role: "machine",
    proxy: { type: "obb", half: [0.55, 0.45, 0.55] },
    poseAt: (t) => ({ center: [0, 0.45, -0.5 - Math.min(t, 2) * 0.35] }), // para a 5 cm do muro
  });
  const r = f.run();
  assert.equal(r.ok, true, f.format(r));
  assert.equal(r.episodes.length, 0);
});

test("pé/canela atravessando cama na transição reprova (classe de defeito real: transição sentado→em pé)", () => {
  const f = createFiscal({ fps: 30, duration: 2 });
  f.addPart(box("cama", "quarto", "support", [0.55, 0.275, 1.0], [-2.35, 0.275, -1.9]));
  f.addPart({
    id: "hero-shin-r", assembly: "hero", role: "actor",
    proxy: { type: "capsule", r: 0.04 },
    // desce da borda: começa sobre a cama, termina dentro dela
    poseAt: (t) => {
      const k = Math.min(t, 1);
      return { a: [-1.9, 0.75 - k * 0.45, -2.1], b: [-1.9, 0.45 - k * 0.35, -2.1] };
    },
  });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.pair.includes("hero-shin-r") && e.pair.includes("cama")));
});

test("pé dentro do criado-mudo reprova", () => {
  const f = createFiscal({ fps: 30, duration: 1 });
  f.addPart(box("criado-mudo", "quarto", "structure", [0.25, 0.375, 0.3], [-1.5, 0.375, -2.65]));
  f.addPart({
    id: "hero-foot-r", assembly: "hero", role: "actor",
    proxy: { type: "sphere", r: 0.05 },
    pose: { center: [-1.5, 0.1, -2.65] },
  });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors[0].maxPenetration > 0.1, "profundidade não satura dentro da caixa");
});

test("junta da mesma montagem e perna sob cobertor declarado não viram erro", () => {
  const f = createFiscal({ fps: 30, duration: 2 });
  // tronco × coxa: mesma assembly -> nem testa (anti-ruído de montagem)
  f.addPart({
    id: "hero-trunk", assembly: "hero", role: "actor",
    proxy: { type: "capsule", r: 0.12 }, pose: { a: [0, 0.6, 0], b: [0, 1.0, 0] },
  });
  f.addPart({
    id: "hero-thigh-r", assembly: "hero", role: "actor",
    proxy: { type: "capsule", r: 0.055 }, pose: { a: [0.08, 0.62, 0], b: [0.08, 0.35, 0.1] },
  });
  // cobertor: soft-cover não é collider duro; saída pela borda via guard
  f.addPart(box("cobertor", "quarto", "soft-cover", [0.5, 0.08, 0.35], [0, 0.6, 0.35]));
  f.addGuard(packs.coverGuard({
    pointAt: (t) => [0.08, 0.6, 0.35 + t * 0.4], // sai pela borda em z
    boxAt: () => ({ x0: -0.5, x1: 0.5, y0: 0.52, y1: 0.68, z0: 0, z1: 0.7 }),
    pair: ["hero-thigh-r", "cobertor"],
  }));
  const r = f.run();
  assert.equal(r.ok, true, f.format(r));
  assert.equal(r.episodes.length, 0);
});

test("sair pelo topo do cobertor reprova", () => {
  const f = createFiscal({ fps: 30, duration: 2 });
  f.addGuard(packs.coverGuard({
    pointAt: (t) => [0, 0.55 + t * 0.2, 0.35], // sobe através do tecido
    boxAt: () => ({ x0: -0.5, x1: 0.5, y0: 0.52, y1: 0.68, z0: 0, z1: 0.7 }),
    pair: ["hero-shin-r", "cobertor"],
  }));
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "cover-exit-top"));
});

test("exceção de montagem: janela embutida 2 cm ok, 15 cm erro", () => {
  const build = (depth) => {
    const f = createFiscal({ fps: 30, duration: 1 });
    f.addPart(box("parede", "quarto", "structure", [2, 1.5, 0.05], [0, 1.5, -2]));
    f.addPart(box("janela", "quarto-janela", "mounted", [0.4, 0.5, 0.1], [0, 1.6, -1.95 + 0.1 - depth]));
    f.addException({
      pair: ["janela", "parede"], kind: "mount", maxDepth: 0.03,
      reason: "janela embutida na parede",
    });
    return f;
  };
  assert.equal(build(0.02).run().ok, true);
  const bad = build(0.15).run();
  assert.equal(bad.ok, false);
  assert.ok(bad.notes.some((n) => n.includes("exceção excedida")));
});

test("texto cobrindo rosto e assunto fora de enquadramento reprovam", () => {
  const f = createFiscal({ fps: 30, duration: 1 });
  f.addScreenBox({ id: "rosto-leo", role: "subject", rect: { x: 0.3, y: 0.25, w: 0.4, h: 0.3 } });
  f.addScreenBox({ id: "legenda", role: "text", rect: { x: 0.25, y: 0.3, w: 0.5, h: 0.12 } });
  f.addScreenBox({ id: "urso", role: "subject", rect: { x: 1.2, y: 0.4, w: 0.3, h: 0.3 } });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "text-over-subject"));
  assert.ok(r.errors.some((e) => e.rule === "out-of-frame"));
});

test("rótulo cobrindo prédio no pixel-map reprova; sync com narração também", () => {
  const f = createFiscal({ fps: 30, duration: 3 });
  packs.pixelMap(f);
  f.addScreenBox({ id: "predio-mercado", role: "building", rect: { x: 0.4, y: 0.4, w: 0.25, h: 0.25 } });
  f.addScreenBox({ id: "rotulo-mercado", role: "label", rect: { x: 0.42, y: 0.45, w: 0.3, h: 0.08 } });
  f.addSyncCheck({ id: "predio-mercado", visibleFrom: 1.0, wordTime: 1.6 });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "label-over-building"));
  assert.ok(r.errors.some((e) => e.rule === "sync"));
});

test("caixa rotacionada: canto no muro reprova, OBB livre com AABB sobreposto aprova", () => {
  const build = (z) => {
    const f = createFiscal({ fps: 30, duration: 1 });
    f.addPart(box("muro", "obra", "structure", [3, 1.2, 0.1], [0, 1.2, -2]));
    f.addPart({
      id: "viga", assembly: "peca", role: "prop",
      proxy: { type: "obb", half: [0.9, 0.1, 0.1] },
      pose: { center: [0, 1.0, z], yaw: Math.PI / 4 },
    });
    return f.run();
  };
  assert.equal(build(-1.45).ok, false, "canto da viga a 45° entra no muro");
  assert.equal(build(-1.1).ok, true, "OBB livre mesmo com AABB encostando");
});

test("parede fina atravessada entre frames é pega pela subdivisão adaptativa", () => {
  const f = createFiscal({ fps: 30, duration: 1 });
  f.addPart(box("parede-fina", "obra", "structure", [2, 1.5, 0.02], [0, 1.5, -1]));
  f.addPart({
    id: "projetil", assembly: "peca", role: "prop",
    proxy: { type: "sphere", r: 0.03 },
    // 6 m/s: a 30fps anda 20 cm/frame — amostras base pulam a parede
    poseAt: (t) => ({ center: [0, 1.0, -0.4 - t * 6] }),
  });
  const r = f.run();
  assert.equal(r.ok, false, f.format(r));
  assert.ok(r.stats.samples > r.stats.baseSamples, "subdividiu");
});

test("peça sem proxy é erro de cobertura, não silêncio", () => {
  const f = createFiscal({ fps: 30, duration: 1 });
  f.addPart({ id: "maquina-sem-proxy", assembly: "maquina", role: "machine" });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "coverage"));
});

test("peça que nasce dentro de outra é spawn-inside", () => {
  const f = createFiscal({ fps: 30, duration: 3 });
  f.addPart(box("parede", "obra", "structure", [2, 1.5, 0.2], [0, 1.5, -1]));
  f.addPart({
    ...box("bloco", "peca", "prop", [0.3, 0.3, 0.3], [0, 0.3, -1]),
    visibleAt: (t) => t >= 1.5,
  });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "spawn-inside"));
});

test("câmera: alvo fora do enquadramento e câmera dentro da parede", () => {
  const f = createFiscal({ fps: 30, duration: 1 });
  f.addPart(box("parede", "quarto", "structure", [3, 1.5, 0.1], [0, 1.5, -3]));
  f.addPart({
    id: "hero-head", assembly: "hero", role: "actor",
    proxy: { type: "sphere", r: 0.11 }, pose: { center: [2.5, 1.0, -2] },
  });
  f.setCamera({
    pose: { position: [0, 1.4, -3.05], target: [0, 1.0, -2], fov: 45, aspect: 9 / 16 },
    targets: [{ id: "hero-head" }],
  });
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "framing"));
  assert.ok(r.errors.some((e) => e.rule === "camera-inside"));
});

test("guards: rosto de costas, giro sentado e pé deslizando", () => {
  const f = createFiscal({ fps: 30, duration: 2 });
  f.addGuard(packs.faceToCameraGuard({
    facingAt: () => [0, 0, -1], cameraAt: () => [0, 1.4, 2], headAt: () => [0, 1.1, 0],
    pair: ["hero-head", "câmera"],
  }));
  f.addGuard(packs.yawGuard({
    yawAt: (t) => t * 0.8, window: [0, 2], pair: ["hero", "cama"],
  }));
  f.addGuard(packs.footPlantGuard({
    footAt: (t) => [t * 0.1, 0, 0], plantedAt: () => true, pair: ["hero-foot-r", "chão"],
  }));
  const r = f.run();
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.rule === "face-to-camera"));
  assert.ok(r.errors.some((e) => e.rule === "yaw-still"));
  assert.ok(r.errors.some((e) => e.rule === "foot-slide"));
});

test("qualidade: separação de valor e contraste", () => {
  assert.equal(quality.valueSeparation(0x1a3a5c, 0xf0ead8).ok, true);
  assert.equal(quality.valueSeparation(0xe8e2d4, 0xf0ead8).ok, false, "parede clara em fundo claro some");
  assert.ok(quality.HOUSE_LIGHTING.variantA.toneMapping === "NeutralToneMapping");
});

test("tempo: timeline de 75 s amostrada em segundos, não minutos", () => {
  const f = createFiscal({ fps: 30, duration: 75 });
  packs.comoConstroi(f);
  // obra: muro, laje, 12 blocos nascendo em sequência, máquina andando
  f.addPart(box("muro", "obra", "structure", [4, 1.5, 0.15], [0, 1.5, -3]));
  f.addPart(box("laje", "obra", "support", [4, 0.05, 4], [0, -0.05, 0]));
  for (let i = 0; i < 12; i++) {
    const nasce = 5 + i * 5;
    f.addPart({
      ...box(`bloco-${i}`, `bloco-${i}`, "prop", [0.4, 0.25, 0.4],
        [-3 + (i % 6) * 1.1, 0.25 + Math.floor(i / 6) * 0.5, -2.2]),
      visibleAt: (t) => t >= nasce,
    });
  }
  f.addPart({
    id: "escavadeira", assembly: "maquina", role: "machine",
    proxy: { type: "obb", half: [0.7, 0.6, 0.9] },
    poseAt: (t) => ({ center: [Math.sin(t * 0.15) * 2.2, 0.6, -0.6], yaw: Math.cos(t * 0.15) * 0.6 }),
  });
  f.addPart({
    id: "operario", assembly: "operario", role: "actor",
    proxy: { type: "capsule", r: 0.14 },
    poseAt: (t) => {
      const x = Math.sin(t * 0.3) * 1.5;
      return { a: [x, 0.14, 0.8], b: [x, 1.1, 0.8] };
    },
  });
  const r = f.run();
  console.log(
    `    [tempo] 75s @30fps: ${r.stats.samples} amostras, ${r.stats.pairsTested} pares, ${r.stats.elapsedMs} ms`
  );
  assert.equal(r.ok, true, f.format(r));
  assert.ok(r.stats.elapsedMs < 10000, `fiscal lento demais: ${r.stats.elapsedMs} ms`);
});
