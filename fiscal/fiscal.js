"use strict";
/**
 * fiscal/fiscal.js — o fiscal de cena do video-3d.
 *
 * Origem: checks de cena existentes acertavam o defeito real, mas
 * afogavam em centenas de erros de montagem; o validador caseiro de uma
 * cena acertava sem ruído, mas só conhecia aquela cena. O fiscal
 * generaliza esse validador: proxy declarado por
 * papel, matriz de pares anti-ruído, exceções por par+janela+profundidade
 * (nunca por peça), amostragem adaptativa da timeline determinística SEM
 * renderizar, e relatório por episódio com correção em metros/frames.
 *
 * Uso mínimo:
 *   const { createFiscal } = require("./fiscal");
 *   const f = createFiscal({ fps: 30, duration: 12, cuts: [2, 3.5] });
 *   f.addPart({ id:"wall", assembly:"room", role:"structure",
 *               proxy:{type:"obb",half:[2,1.5,0.05]},
 *               pose:{center:[0,1.5,-2]} });
 *   f.addPart({ id:"machine", assembly:"machine", role:"machine",
 *               proxy:{type:"obb",half:[0.5,0.4,0.5]},
 *               poseAt:(t)=>({center:[-1+t*0.2,0.4,-1.2]}) });
 *   const r = f.run();           // r.ok, r.episodes, r.stats
 *   console.log(f.format(r));    // Markdown legível
 *   process.exit(r.ok ? 0 : 1); // exit só reprova em ERRO real
 *
 * Papéis: actor, prop, machine, structure, scenery, support, mounted,
 * soft-cover, decor, sensor. Material: "hard" (tol. 1 cm) ou "soft"
 * (tol. 3 cm — pelúcia/macio comprime; o abraço defeituoso era 12 cm).
 */
const G = require("./geometry");

const STATIC_ROLES = new Set(["structure", "scenery", "support", "mounted"]);
const MOVING_ROLES = new Set(["actor", "prop", "machine"]);
const DEFAULT_TOL = { hard: 0.01, soft: 0.03 };

function createFiscal(opts = {}) {
  const fps = opts.fps || 30;
  const duration = opts.duration || 0;
  const cuts = [...(opts.cuts || [])].sort((a, b) => a - b);
  const maxStep = opts.maxStep ?? 0.02; // deslocamento máx. entre amostras (m)
  const maxDepth = opts.maxSubdivide ?? 7;

  const parts = [];
  const byId = new Map();
  const exceptions = [];
  const guards = [];
  const screenBoxes = [];
  const syncChecks = [];
  const clearanceRules = [];
  const selfCheckPairs = new Set();
  let camera = null;

  const poseCache = new Map(); // `${id}@${t}` -> shape|null

  function shapeAt(part, t) {
    const key = part.id + "@" + t.toFixed(6);
    if (poseCache.has(key)) return poseCache.get(key);
    let shape = null;
    const visible = part.visibleAt ? part.visibleAt(t) : true;
    if (visible && part.proxy) {
      const pose = part.poseAt ? part.poseAt(t) : part.pose || {};
      shape = materialize(part.proxy, pose);
    }
    poseCache.set(key, shape);
    return shape;
  }

  function materialize(proxy, pose) {
    if (proxy.type === "obb") {
      return {
        type: "obb",
        center: pose.center || proxy.center || [0, 0, 0],
        axes: pose.axes || (pose.euler ? G.axesFromEuler(pose.euler)
          : pose.yaw != null ? G.axesFromYaw(pose.yaw) : proxy.axes || G.IDENTITY),
        half: pose.half || proxy.half,
      };
    }
    if (proxy.type === "sphere") {
      return { type: "sphere", center: pose.center || proxy.center || [0, 0, 0], r: proxy.r };
    }
    if (proxy.type === "capsule") {
      return {
        type: "capsule",
        a: pose.a || proxy.a, b: pose.b || proxy.b, r: proxy.r,
      };
    }
    throw new Error(`fiscal: proxy desconhecido ${proxy.type}`);
  }

  function addPart(part) {
    if (!part.id) throw new Error("fiscal: peça sem id");
    if (byId.has(part.id)) throw new Error(`fiscal: id duplicado ${part.id}`);
    const p = {
      assembly: part.assembly || part.id,
      role: part.role || "prop",
      material: part.material || "hard",
      ...part,
    };
    parts.push(p);
    byId.set(p.id, p);
    return p;
  }

  /** Exceção escopada: par + janela + profundidade máxima + motivo. */
  function addException(ex) {
    exceptions.push({ kind: "mount", maxDepth: 0, window: [0, duration], ...ex, used: 0, exceeded: 0 });
  }

  function addGuard(guard) { guards.push(guard); }
  function addScreenBox(box) { screenBoxes.push(box); }
  function addSyncCheck(check) { syncChecks.push(check); }
  function addClearanceRule(rule) { clearanceRules.push(rule); }
  function addSelfCheck(idA, idB) { selfCheckPairs.add(pairKey(idA, idB)); }
  function setCamera(cam) { camera = cam; }

  const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

  function exceptionFor(a, b, t, penetration) {
    for (const ex of exceptions) {
      const [x, y] = ex.pair;
      const match = (x === a.id && y === b.id) || (x === b.id && y === a.id);
      if (!match) continue;
      if (t < ex.window[0] || t > ex.window[1]) continue;
      if (penetration <= ex.maxDepth + tolerance(a, b)) { ex.used++; return ex; }
      ex.exceeded++;
      return null;
    }
    return null;
  }

  function tolerance(a, b) {
    if (a.tolerance != null || b.tolerance != null)
      return Math.max(a.tolerance || 0, b.tolerance || 0);
    return (a.material === "soft" || b.material === "soft")
      ? DEFAULT_TOL.soft : DEFAULT_TOL.hard;
  }

  /** Matriz de pares padrão — o anti-ruído. Retorna null p/ não testar. */
  function pairRule(a, b) {
    if (a.role === "decor" || b.role === "decor") return null;
    if (a.role === "sensor" || b.role === "sensor") return null;
    if (a.role === "soft-cover" || b.role === "soft-cover") return null; // regra própria (packs)
    if (a.assembly === b.assembly && !selfCheckPairs.has(pairKey(a.id, b.id))) return null;
    const aStatic = STATIC_ROLES.has(a.role), bStatic = STATIC_ROLES.has(b.role);
    if (aStatic && bStatic) return { kind: "static", severity: "error" };
    if (MOVING_ROLES.has(a.role) || MOVING_ROLES.has(b.role))
      return { kind: "collision", severity: "error" };
    return { kind: "collision", severity: "error" };
  }

  function clearanceMin(a, b) {
    let min = 0;
    for (const rule of clearanceRules) {
      const roles = rule.roles || [];
      const match =
        (roles.includes(a.role) && roles.includes(b.role)) ||
        (rule.pair && pairKey(rule.pair[0], rule.pair[1]) === pairKey(a.id, b.id));
      if (match) min = Math.max(min, rule.min || 0);
    }
    if (a.minClearance && STATIC_ROLES.has(b.role)) min = Math.max(min, a.minClearance);
    if (b.minClearance && STATIC_ROLES.has(a.role)) min = Math.max(min, b.minClearance);
    return min;
  }

  /** Tempos de amostragem: base no fps + subdivisão por deslocamento. */
  function sampleTimes() {
    const base = [];
    const n = Math.max(1, Math.round(duration * fps));
    for (let i = 0; i <= n; i++) base.push(Math.min(duration, i / fps));
    for (const c of cuts) {
      if (c > 0 && c < duration) { base.push(c - 1e-4, c); }
    }
    base.sort((x, y) => x - y);
    const times = new Set(base.map((t) => +t.toFixed(6)));

    const moving = parts.filter((p) => p.poseAt);
    const displacement = (t0, t1) => {
      let max = 0;
      for (const p of moving) {
        const s0 = shapeAt(p, t0), s1 = shapeAt(p, t1);
        if (!s0 || !s1) continue;
        const p0 = G.shapePoints(s0), p1 = G.shapePoints(s1);
        for (let i = 0; i < Math.min(p0.length, p1.length); i++)
          max = Math.max(max, G.len(G.sub(p1[i], p0[i])));
      }
      return max;
    };
    const crossesCut = (t0, t1) => cuts.some((c) => c > t0 + 1e-6 && c < t1 - 1e-6);
    const subdivide = (t0, t1, depth) => {
      if (depth >= maxDepth || crossesCut(t0, t1)) return;
      if (displacement(t0, t1) <= maxStep) return;
      const mid = (t0 + t1) / 2;
      times.add(+mid.toFixed(6));
      subdivide(t0, mid, depth + 1);
      subdivide(mid, t1, depth + 1);
    };
    for (let i = 0; i + 1 < base.length; i++) subdivide(base[i], base[i + 1], 0);
    return [...times].sort((a, b) => a - b);
  }

  function run() {
    const started = Date.now();
    poseCache.clear();
    for (const ex of exceptions) { ex.used = 0; ex.exceeded = 0; }
    for (const g of guards) if (g.reset) g.reset();

    const findings = []; // achados por amostra, antes de fundir em episódio
    const coverageErrors = parts.filter((p) => !p.proxy && p.role !== "decor");
    for (const p of coverageErrors) {
      findings.push({
        rule: "coverage", severity: "error", pair: [p.id, "—"],
        t: 0, penetration: 0,
        message: `peça "${p.id}" (${p.role}) sem proxy declarado — fiscal cego para ela`,
        correction: "declarar proxy no contrato de cena",
      });
    }

    const times = sampleTimes();
    let pairsTested = 0;
    const staticDone = new Set();
    const wasVisible = new Map(parts.map((p) => [p.id, false]));

    for (const t of times) {
      const shapes = new Map();
      for (const p of parts) shapes.set(p.id, shapeAt(p, t));

      for (let i = 0; i < parts.length; i++) {
        for (let j = i + 1; j < parts.length; j++) {
          let a = parts[i], b = parts[j];
          // correção sempre manda mover quem se move, não a parede
          if (STATIC_ROLES.has(a.role) && MOVING_ROLES.has(b.role)) [a, b] = [b, a];
          const rule = pairRule(a, b);
          if (!rule) continue;
          const sa = shapes.get(a.id), sb = shapes.get(b.id);
          if (!sa || !sb) continue;
          if (rule.kind === "static") {
            const k = pairKey(a.id, b.id);
            if (staticDone.has(k)) continue;
            staticDone.add(k);
          }
          // broadphase: esferas envolventes
          const ba = G.boundingSphere(sa), bb = G.boundingSphere(sb);
          const centerDist = G.len(G.sub(ba.center, bb.center));
          const clearMin = clearanceMin(a, b);
          if (centerDist > ba.r + bb.r + clearMin) { pairsTested++; continue; }
          pairsTested++;
          const hit = G.collide(sa, sb);
          const tol = tolerance(a, b);
          if (hit.penetration > tol) {
            if (exceptionFor(a, b, t, hit.penetration)) continue;
            const spawn = !wasVisible.get(a.id) || !wasVisible.get(b.id);
            findings.push({
              rule: spawn && t > 0 ? "spawn-inside" : "collision",
              severity: "error",
              pair: [a.id, b.id],
              t, penetration: hit.penetration, normal: hit.normal, point: hit.point,
              message: `${a.id} × ${b.id}: penetração ${(hit.penetration * 1000).toFixed(0)} mm`,
              correction: correctionText(a, hit),
            });
          } else if (clearMin > 0 && hit.separation > 0 && hit.separation < clearMin) {
            findings.push({
              rule: "clearance", severity: "warning",
              pair: [a.id, b.id],
              t, penetration: 0, separation: hit.separation, normal: hit.normal,
              message: `${a.id} × ${b.id}: folga de só ${(hit.separation * 1000).toFixed(0)} mm (mín. ${(clearMin * 1000).toFixed(0)} mm)`,
              correction: correctionText(a, { ...hit, penetration: clearMin - hit.separation }),
            });
          }
        }
      }

      for (const p of parts) wasVisible.set(p.id, !!shapes.get(p.id));

      // guards de história (aditivos, nunca substituem colisão)
      for (const g of guards) {
        if (g.window && (t < g.window[0] || t > g.window[1])) continue;
        const out = g.check(t, { shapeAt: (id) => shapes.get(id), part: (id) => byId.get(id) });
        if (out) {
          findings.push({
            rule: g.id, severity: out.severity || "error",
            pair: out.pair || [g.id, "—"], t,
            penetration: out.penetration || 0,
            message: out.message || g.id,
            correction: out.correction || "",
          });
        }
      }

      runScreenChecks(t, findings);
      runCameraChecks(t, shapes, findings);
    }

    for (const s of syncChecks) {
      const drift = Math.abs(s.visibleFrom - s.wordTime);
      if (drift > (s.tolerance ?? 0.08)) {
        findings.push({
          rule: "sync", severity: "error", pair: [s.id, "narração"], t: s.visibleFrom,
          penetration: 0,
          message: `"${s.id}" aparece em ${s.visibleFrom.toFixed(2)}s mas a palavra é em ${s.wordTime.toFixed(2)}s (Δ ${drift.toFixed(2)}s)`,
          correction: `mover nascimento para ${s.wordTime.toFixed(2)}s`,
        });
      }
    }

    const episodes = mergeEpisodes(findings);
    const warnings = [];
    for (const ex of exceptions) {
      if (ex.used === 0 && ex.exceeded === 0)
        warnings.push(`exceção nunca usada: ${ex.pair.join(" × ")} (${ex.reason || ex.kind}) — remover ou revisar`);
      if (ex.exceeded > 0)
        warnings.push(`exceção excedida ${ex.exceeded}×: ${ex.pair.join(" × ")} passou do teto de ${(ex.maxDepth * 1000).toFixed(0)} mm`);
    }

    const errors = episodes.filter((e) => e.severity === "error");
    const warns = episodes.filter((e) => e.severity === "warning");
    return {
      ok: errors.length === 0,
      fps, duration,
      episodes, errors, warnings: warns, notes: warnings,
      stats: {
        samples: times.length,
        baseSamples: Math.round(duration * fps) + 1,
        pairsTested,
        parts: parts.length,
        screenBoxes: screenBoxes.length,
        guards: guards.length,
        elapsedMs: Date.now() - started,
      },
      exceptions: exceptions.map((e) => ({
        pair: e.pair, kind: e.kind, maxDepth: e.maxDepth,
        window: e.window, reason: e.reason, used: e.used, exceeded: e.exceeded,
      })),
    };
  }

  function correctionText(part, hit) {
    const d = hit.penetration;
    const n = hit.normal || [0, 1, 0];
    const axisNames = ["x", "y", "z"];
    const i = n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    const sign = n[i] >= 0 ? "+" : "−";
    return `mover "${part.id}" ${sign}${d.toFixed(3)} m em ${axisNames[i]} (ou atrasar/adiantar o beat)`;
  }

  function runScreenChecks(t, findings) {
    const boxes = screenBoxes
      .filter((b) => !b.visibleAt || b.visibleAt(t))
      .map((b) => ({ ...b, rect: b.rectAt ? b.rectAt(t) : b.rect }));
    for (const b of boxes) {
      const r = b.rect;
      const margin = b.safeMargin ?? 0.04;
      if (r.x < margin || r.y < margin || r.x + r.w > 1 - margin || r.y + r.h > 1 - margin) {
        if (b.role === "text" || b.role === "label") {
          findings.push({
            rule: "safe-area", severity: "error", pair: [b.id, "quadro"], t, penetration: 0,
            message: `"${b.id}" fora da safe-area (margem ${(margin * 100).toFixed(0)}%)`,
            correction: "trazer para dentro da margem",
          });
        }
      }
      if (r.x + r.w < 0 || r.x > 1 || r.y + r.h < 0 || r.y > 1) {
        findings.push({
          rule: "out-of-frame", severity: b.role === "subject" ? "error" : "warning",
          pair: [b.id, "quadro"], t, penetration: 0,
          message: `"${b.id}" totalmente fora do quadro`,
          correction: "reenquadrar câmera ou objeto",
        });
      }
      if (b.fg && b.bg) {
        const ratio = contrastRatio(b.fg, b.bg);
        const min = b.largeText ? 3 : 4.5;
        if (ratio < min) {
          findings.push({
            rule: "contrast", severity: "warning", pair: [b.id, "fundo"], t, penetration: 0,
            message: `"${b.id}" contraste ${ratio.toFixed(2)}:1 < ${min}:1 (WCAG)`,
            correction: "escurecer fundo ou clarear texto",
          });
        }
      }
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.rect.x + a.rect.w, b.rect.x + b.rect.w) - Math.max(a.rect.x, b.rect.x);
        const oy = Math.min(a.rect.y + a.rect.h, b.rect.y + b.rect.h) - Math.max(a.rect.y, b.rect.y);
        if (ox <= 0 || oy <= 0) continue;
        const overlapArea = ox * oy;
        const smaller = Math.min(a.rect.w * a.rect.h, b.rect.w * b.rect.h);
        const frac = smaller > 0 ? overlapArea / smaller : 0;
        const textSubject =
          (a.role === "text" && b.role === "subject") || (b.role === "text" && a.role === "subject");
        const labelBuilding =
          (a.role === "label" && b.role === "building") || (b.role === "label" && a.role === "building");
        const textText = a.role === "text" && b.role === "text";
        const layerData =
          (a.role === "layer" && b.role === "data") || (b.role === "layer" && a.role === "data");
        if ((textSubject || labelBuilding || textText || layerData) && frac > 0.08) {
          findings.push({
            rule: textSubject ? "text-over-subject"
              : labelBuilding ? "label-over-building"
              : textText ? "text-over-text" : "layer-over-data",
            severity: "error", pair: [a.id, b.id], t, penetration: 0,
            message: `"${a.id}" cobre ${(frac * 100).toFixed(0)}% de "${b.id}"`,
            correction: "mover texto/rótulo ou reenquadrar",
          });
        }
      }
    }
  }

  function runCameraChecks(t, shapes, findings) {
    if (!camera) return;
    const pose = camera.poseAt ? camera.poseAt(t) : camera.pose;
    if (!pose || !pose.position || !pose.target) return;
    const fwd = G.norm(G.sub(pose.target, pose.position));
    const right = G.norm(G.cross(fwd, pose.up || [0, 1, 0]));
    const up = G.cross(right, fwd);
    const tanV = Math.tan(((pose.fov || 45) * Math.PI) / 360);
    const tanH = tanV * (pose.aspect || 9 / 16);
    for (const target of camera.targets || []) {
      const shape = shapes.get(target.id);
      if (!shape) continue;
      const center = G.boundingSphere(shape).center;
      const d = G.sub(center, pose.position);
      const z = G.dot(d, fwd);
      const margin = target.margin ?? 0.08;
      if (z <= 0.05) {
        findings.push({
          rule: "framing", severity: "error", pair: [target.id, "câmera"], t, penetration: 0,
          message: `"${target.id}" atrás da câmera`,
          correction: "reenquadrar",
        });
        continue;
      }
      const ndcX = G.dot(d, right) / (z * tanH);
      const ndcY = G.dot(d, up) / (z * tanV);
      if (Math.abs(ndcX) > 1 - margin || Math.abs(ndcY) > 1 - margin) {
        findings.push({
          rule: "framing", severity: "error", pair: [target.id, "câmera"], t, penetration: 0,
          message: `"${target.id}" fora do enquadramento (NDC ${ndcX.toFixed(2)}, ${ndcY.toFixed(2)})`,
          correction: "mover câmera/alvo para dentro da margem",
        });
      }
    }
    // câmera dentro de estrutura
    for (const p of parts) {
      if (!STATIC_ROLES.has(p.role)) continue;
      const shape = shapes.get(p.id);
      if (!shape || shape.type !== "obb") continue;
      const sd = G.signedDistPointOBB(pose.position, shape);
      if (sd.dist < 0.05) {
        findings.push({
          rule: "camera-inside", severity: "error", pair: ["câmera", p.id], t,
          penetration: Math.max(0, -sd.dist),
          message: `câmera a ${(Math.max(sd.dist, 0) * 1000).toFixed(0)} mm de "${p.id}" (dentro ou colada)`,
          correction: "afastar câmera da estrutura",
        });
      }
    }
  }

  /** Funde amostras contíguas do mesmo par+regra num episódio. */
  function mergeEpisodes(findings) {
    const sorted = [...findings].sort((a, b) => a.t - b.t);
    const episodes = [];
    const open = new Map();
    const gapMax = 2.5 / fps;
    for (const f of sorted) {
      const key = f.rule + "|" + f.pair.join("|") + "|" + f.severity;
      const ep = open.get(key);
      if (ep && f.t - ep.tEnd <= gapMax) {
        ep.tEnd = f.t;
        ep.samples++;
        if ((f.penetration || 0) > ep.maxPenetration) {
          ep.maxPenetration = f.penetration;
          ep.worstT = f.t;
          ep.message = f.message;
          ep.correction = f.correction;
          ep.point = f.point;
        }
        if (f.separation != null && (ep.minSeparation == null || f.separation < ep.minSeparation))
          ep.minSeparation = f.separation;
      } else {
        const novo = {
          id: "ep-" + String(episodes.length + 1).padStart(2, "0"),
          rule: f.rule, severity: f.severity, pair: f.pair,
          tStart: f.t, tEnd: f.t, worstT: f.t, samples: 1,
          maxPenetration: f.penetration || 0,
          minSeparation: f.separation ?? null,
          message: f.message, correction: f.correction, point: f.point,
        };
        episodes.push(novo);
        open.set(key, novo);
      }
    }
    for (const ep of episodes) {
      ep.frameStart = Math.round(ep.tStart * fps);
      ep.frameEnd = Math.round(ep.tEnd * fps);
      ep.worstFrame = Math.round(ep.worstT * fps);
    }
    episodes.sort((a, b) =>
      (a.severity === b.severity
        ? b.maxPenetration - a.maxPenetration || a.tStart - b.tStart
        : a.severity === "error" ? -1 : 1));
    episodes.forEach((e, i) => (e.id = "ep-" + String(i + 1).padStart(2, "0")));
    return episodes;
  }

  function format(result) {
    const lines = [];
    lines.push(
      `FISCAL ${result.ok ? "APROVADO" : "REPROVADO"} — ` +
      `${result.errors.length} erro(s), ${result.warnings.length} aviso(s), ` +
      `${result.stats.samples} amostras (${result.stats.baseSamples} base @${fps}fps), ` +
      `${result.stats.parts} peças, ${result.stats.elapsedMs} ms`
    );
    for (const ep of result.episodes) {
      const tag = ep.severity === "error" ? "ERRO " : "AVISO";
      const range = ep.frameStart === ep.frameEnd
        ? `frame ${ep.frameStart} (t=${ep.tStart.toFixed(2)}s)`
        : `frames ${ep.frameStart}–${ep.frameEnd} (t=${ep.tStart.toFixed(2)}–${ep.tEnd.toFixed(2)}s)`;
      lines.push(`${tag} ${ep.id} [${ep.rule}] ${range}: ${ep.message}`);
      if (ep.correction) lines.push(`       correção: ${ep.correction}`);
    }
    for (const note of result.notes) lines.push(`NOTA ${note}`);
    if (result.ok && result.episodes.length === 0)
      lines.push("Nenhum defeito geométrico/de tela encontrado nas regras declaradas.");
    return lines.join("\n");
  }

  return {
    addPart, addException, addGuard, addScreenBox, addSyncCheck,
    addClearanceRule, addSelfCheck, setCamera, run, format,
    parts, byId,
  };
}

/** Contraste WCAG 2.x entre duas cores hex (#rrggbb ou 0xrrggbb). */
function contrastRatio(fg, bg) {
  const lum = (c) => {
    const n = typeof c === "number" ? c : parseInt(String(c).replace("#", ""), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const l1 = lum(fg), l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

module.exports = { createFiscal, contrastRatio, DEFAULT_TOL };
