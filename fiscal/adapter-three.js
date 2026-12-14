"use strict";
/**
 * fiscal/adapter-three.js — registra meshes Three.js nomeados no fiscal.
 * Duck-typed: não importa three; usa updateWorldMatrix/matrixWorld e
 * geometry.boundingBox. Roda em Node sem renderer, desde que a cena seja
 * função pura de t: updateScene(t) posiciona tudo, o fiscal lê as matrizes.
 *
 *   const adapter = createThreeAdapter(fiscal, (t) => updateWorld(t));
 *   adapter.addMesh(bedMesh,  { id:"bed", assembly:"room", role:"support" });
 *   adapter.addCapsule(legMesh, { id:"hero-shin-r", assembly:"hero",
 *     role:"actor", localA:[0,0,0], localB:[0,-0.25,0], r:0.04 });
 */
const G = require("./geometry");

function applyMatrix(elements, p) {
  const e = elements;
  const w = e[3] * p[0] + e[7] * p[1] + e[11] * p[2] + e[15] || 1;
  return [
    (e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12]) / w,
    (e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13]) / w,
    (e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]) / w,
  ];
}

function decompose(elements) {
  const e = elements;
  const col = (j) => [e[j * 4], e[j * 4 + 1], e[j * 4 + 2]];
  const scale = [G.len(col(0)), G.len(col(1)), G.len(col(2))];
  const axes = [0, 1, 2].map((j) => G.norm(col(j)));
  return { position: [e[12], e[13], e[14]], axes, scale };
}

function createThreeAdapter(fiscal, updateScene) {
  let lastT = null;
  const ensureUpdated = (t) => {
    if (lastT !== t) { updateScene(t); lastT = t; }
  };

  function addMesh(mesh, opts) {
    if (!mesh.geometry) throw new Error(`adapter: ${opts.id} sem geometry`);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    const localCenter = [
      (bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2,
    ];
    const localHalf = [
      (bb.max.x - bb.min.x) / 2, (bb.max.y - bb.min.y) / 2, (bb.max.z - bb.min.z) / 2,
    ];
    const margin = opts.margin ?? 0;
    return fiscal.addPart({
      ...opts,
      proxy: { type: "obb", half: localHalf.map((h) => h + margin) },
      poseAt(t) {
        ensureUpdated(t);
        mesh.updateWorldMatrix(true, false);
        const { axes, scale } = decompose(mesh.matrixWorld.elements);
        // escala não-uniforme entra no half (proxy em unidades de mundo)
        return {
          center: applyMatrix(mesh.matrixWorld.elements, localCenter),
          axes,
          half: localHalf.map((h, i) => h * scale[i] + margin),
        };
      },
    });
  }

  function addCapsule(object, opts) {
    const { localA, localB, r, ...rest } = opts;
    return fiscal.addPart({
      ...rest,
      proxy: { type: "capsule", r },
      poseAt(t) {
        ensureUpdated(t);
        object.updateWorldMatrix(true, false);
        return {
          a: applyMatrix(object.matrixWorld.elements, localA),
          b: applyMatrix(object.matrixWorld.elements, localB),
        };
      },
    });
  }

  function addSphere(object, opts) {
    const { localCenter = [0, 0, 0], r, ...rest } = opts;
    return fiscal.addPart({
      ...rest,
      proxy: { type: "sphere", r },
      poseAt(t) {
        ensureUpdated(t);
        object.updateWorldMatrix(true, false);
        return { center: applyMatrix(object.matrixWorld.elements, localCenter) };
      },
    });
  }

  return { addMesh, addCapsule, addSphere };
}

module.exports = { createThreeAdapter, applyMatrix, decompose };
