"use strict";
/** Exemplo Como Constrói: betoneira entrando e encostando no muro.
 *  FISCAL_EXEMPLO=limpo node ../cli.js cena-maquina.js  -> aprovado
 *  node ../cli.js cena-maquina.js                       -> máquina no muro
 */
const { createFiscal, packs } = require("../index");

function build() {
  const limpo = process.env.FISCAL_EXEMPLO === "limpo";
  const f = createFiscal({ fps: 30, duration: 6 });
  packs.comoConstroi(f);
  f.addPart({
    id: "muro", assembly: "obra", role: "structure",
    proxy: { type: "obb", half: [3, 1.2, 0.15] },
    pose: { center: [0, 1.2, -2] },
  });
  f.addPart({
    id: "laje", assembly: "obra", role: "support",
    proxy: { type: "obb", half: [3, 0.05, 3] },
    pose: { center: [0, -0.05, 0] },
  });
  f.addPart({
    id: "betoneira", assembly: "maquina", role: "machine",
    proxy: { type: "obb", half: [0.55, 0.45, 0.55] },
    // entra em direção ao muro; na versão suja, atravessa 25 cm
    poseAt: (t) => ({ center: [0, 0.45, -0.4 - Math.min(t, 4) * (limpo ? 0.2 : 0.31)] }),
  });
  return f;
}

module.exports = { build };
