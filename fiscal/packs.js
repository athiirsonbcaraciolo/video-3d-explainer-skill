"use strict";
/**
 * fiscal/packs.js — pacotes de regras por estilo sobre o núcleo genérico.
 * Colisão é núcleo em TODOS os estilos (máquina dentro do muro, pé dentro
 * da cama); o pacote adiciona o que é específico do mundo daquele estilo.
 */
const G = require("./geometry");

/**
 * Como Constrói / Como Funciona: máquina×estrutura com folga mínima,
 * peça nova não nasce dentro de peça existente (spawn-inside já é núcleo),
 * apoio de máquina/peça sobre laje/chão.
 */
function comoConstroi(fiscal, opts = {}) {
  fiscal.addClearanceRule({
    roles: ["machine", "structure"], min: opts.machineClearance ?? 0.02,
  });
  fiscal.addClearanceRule({
    roles: ["prop", "structure"], min: opts.propClearance ?? 0,
  });
  return fiscal;
}

/** Apoio: ponto de baixo da peça sobre uma superfície (y), com janela. */
function supportGuard({ id, bottomAt, surfaceY, window, sinkTol = 0.02, floatTol = 0.03, pair }) {
  return {
    id: id || "support",
    window,
    check(t) {
      const y = bottomAt(t);
      const s = typeof surfaceY === "function" ? surfaceY(t) : surfaceY;
      const gap = y - s;
      if (gap < -sinkTol)
        return {
          pair, penetration: -gap,
          message: `apoio afundado ${(-gap * 1000).toFixed(0)} mm abaixo da superfície`,
          correction: `subir ${(-gap).toFixed(3)} m`,
        };
      if (gap > floatTol)
        return {
          pair, penetration: 0,
          message: `peça flutuando ${(gap * 1000).toFixed(0)} mm acima da superfície`,
          correction: `descer ${gap.toFixed(3)} m ou declarar salto/voo`,
        };
      return null;
    },
  };
}

/**
 * Cobertor/volume macio: pode estar dentro, mas só sai pela BORDA
 * (face x/z), nunca pelo topo — a regra do lençol do validate-v6.
 * boxAt(t) -> {x0,x1,y0,y1,z0,z1}; pointAt(t) -> [x,y,z]
 */
function coverGuard({ id, pointAt, boxAt, window, pair }) {
  let prev = null;
  return {
    id: id || "cover-exit-top",
    window,
    reset() { prev = null; },
    check(t) {
      const p = pointAt(t);
      const b = boxAt(t);
      const inside =
        p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1 && p[2] > b.z0 && p[2] < b.z1;
      let out = null;
      if (prev && prev.inside && !inside) {
        const throughTop =
          p[1] >= b.y1 && prev.p[1] < b.y1 &&
          p[0] > b.x0 && p[0] < b.x1 && p[2] > b.z0 && p[2] < b.z1;
        if (throughTop) {
          out = {
            pair, penetration: 0,
            message: "saiu do cobertor/volume pelo TOPO (atravessando o tecido)",
            correction: "sair pela borda: mover em x/z até fora do volume antes de subir",
          };
        }
      }
      prev = { p, inside };
      return out;
    },
  };
}

/** Rosto/assunto virado para a câmera numa janela (personagem no susto/sorriso). */
function faceToCameraGuard({ id, facingAt, cameraAt, headAt, window, minDot = 0.35, pair }) {
  return {
    id: id || "face-to-camera",
    window,
    check(t) {
      const facing = G.norm(facingAt(t));
      const toCam = G.norm(G.sub(cameraAt(t), headAt(t)));
      const d = G.dot(facing, toCam);
      if (d < minDot)
        return {
          pair, penetration: 0,
          message: `rosto de costas/perfil para a câmera (dot=${d.toFixed(2)} < ${minDot})`,
          correction: "virar o personagem para a câmera nesta janela",
        };
      return null;
    },
  };
}

/** Yaw parado numa janela (não girar sentado) + taxa máxima de giro. */
function yawGuard({ id, yawAt, window, maxDelta = 0.05, maxRatePerFrame = null, fps = 30, pair }) {
  let startYaw = null, prev = null;
  return {
    id: id || "yaw-still",
    window,
    reset() { startYaw = null; prev = null; },
    check(t) {
      const yaw = yawAt(t);
      if (startYaw === null) startYaw = yaw;
      let out = null;
      if (Math.abs(yaw - startYaw) > maxDelta) {
        out = {
          pair, penetration: 0,
          message: `girou ${(((yaw - startYaw) * 180) / Math.PI).toFixed(0)}° numa janela que devia estar parado`,
          correction: "virar só depois de em pé / fora da janela",
        };
      } else if (maxRatePerFrame && prev && t > prev.t) {
        const rate = Math.abs(yaw - prev.yaw) / ((t - prev.t) * fps);
        if (rate > maxRatePerFrame) {
          out = {
            pair, penetration: 0,
            message: `giro rápido demais: ${((rate * 180) / Math.PI).toFixed(1)}°/frame`,
            correction: "espalhar a virada por mais frames",
          };
        }
      }
      prev = { t, yaw };
      return out;
    },
  };
}

/** Pé plantado não desliza: ponto de contato parado enquanto apoiado. */
function footPlantGuard({ id, footAt, plantedAt, window, maxSlide = 0.01, pair }) {
  let anchor = null;
  return {
    id: id || "foot-slide",
    window,
    reset() { anchor = null; },
    check(t) {
      if (!plantedAt(t)) { anchor = null; return null; }
      const p = footAt(t);
      if (!anchor) { anchor = p; return null; }
      const slide = Math.hypot(p[0] - anchor[0], p[2] - anchor[2]);
      if (slide > maxSlide)
        return {
          pair, penetration: 0,
          message: `pé plantado deslizou ${(slide * 1000).toFixed(0)} mm`,
          correction: "travar o pé no mundo durante o apoio (foot locking)",
        };
      return null;
    },
  };
}

/**
 * Pixel-map (Caraguá): rótulo×prédio e nascimento sincronizado com a
 * narração são regras de tela/sync do núcleo; aqui só o atalho de registro.
 */
function pixelMap(fiscal) {
  // screenBoxes role "label"/"building" + addSyncCheck já são núcleo.
  return fiscal;
}

/** Vox/paper: camada×dado e texto×texto são núcleo de tela. */
function voxPaper(fiscal) {
  return fiscal;
}

module.exports = {
  comoConstroi, pixelMap, voxPaper,
  supportGuard, coverGuard, faceToCameraGuard, yawGuard, footPlantGuard,
};
