"use strict";
/**
 * fiscal/geometry.js — matemática própria, pequena e determinística.
 *
 * Formas (proxies) suportadas, em metros, Y-up:
 *   { type:"obb",     center:[x,y,z], axes:[ux,uy,uz], half:[hx,hy,hz] }
 *   { type:"sphere",  center:[x,y,z], r }
 *   { type:"capsule", a:[x,y,z], b:[x,y,z], r }
 *
 * collide(A,B) -> { penetration, separation, normal, point }
 *   penetration > 0  => interpenetração dessa profundidade (m)
 *   separation  > 0  => folga entre as superfícies (m)
 *   normal           => direção unitária para MOVER A e resolver
 * Distância com sinal de verdade: centro dentro da caixa não satura
 * (o bug herdável do sphereHitsBox do locomotion.js).
 */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => {
  const l = len(a);
  return l < 1e-12 ? [1, 0, 0] : scale(a, 1 / l);
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function axesFromEuler(e) {
  // XYZ intrínseco, igual ao Euler padrão do Three.js (R = Rx·Ry·Rz aplicado
  // como colunas: eixo local transformado). Suficiente para proxy.
  const [x, y, z] = e || [0, 0, 0];
  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);
  const rx = [[1, 0, 0], [0, cx, sx], [0, -sx, cx]];
  const ry = [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]];
  const rz = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) =>
    A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
  const R = mul(rx, mul(ry, rz));
  // colunas de R são os eixos locais no mundo
  return [0, 1, 2].map((j) => norm([R[0][j], R[1][j], R[2][j]]));
}
const axesFromYaw = (yaw) => axesFromEuler([0, yaw, 0]);

/** Distância com sinal de um ponto a um OBB. dist<0 dentro. */
function signedDistPointOBB(p, obb) {
  const axes = obb.axes || IDENTITY;
  const d = sub(p, obb.center);
  const local = [dot(d, axes[0]), dot(d, axes[1]), dot(d, axes[2])];
  const q = [
    Math.abs(local[0]) - obb.half[0],
    Math.abs(local[1]) - obb.half[1],
    Math.abs(local[2]) - obb.half[2],
  ];
  const outside = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0));
  const inside = Math.min(Math.max(q[0], q[1], q[2]), 0);
  const dist = outside + inside;
  let normalLocal;
  if (outside > 0) {
    normalLocal = [
      Math.sign(local[0]) * Math.max(q[0], 0),
      Math.sign(local[1]) * Math.max(q[1], 0),
      Math.sign(local[2]) * Math.max(q[2], 0),
    ];
  } else {
    // dentro: sair pela face mais próxima (maior q, o menos negativo)
    const i = q.indexOf(Math.max(q[0], q[1], q[2]));
    normalLocal = [0, 0, 0];
    normalLocal[i] = Math.sign(local[i]) || 1;
  }
  const nl = norm(normalLocal);
  const normal = norm(
    add(add(scale(axes[0], nl[0]), scale(axes[1], nl[1])), scale(axes[2], nl[2]))
  );
  const closestLocal = [
    clamp(local[0], -obb.half[0], obb.half[0]),
    clamp(local[1], -obb.half[1], obb.half[1]),
    clamp(local[2], -obb.half[2], obb.half[2]),
  ];
  const closest = add(
    obb.center,
    add(
      add(scale(axes[0], closestLocal[0]), scale(axes[1], closestLocal[1])),
      scale(axes[2], closestLocal[2])
    )
  );
  return { dist, normal, closest };
}

/** Ponto mais próximo entre dois segmentos (Ericson, RTCD 5.1.9). */
function closestSegmentSegment(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) { s = 0; t = 0; }
  else if (a <= 1e-12) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-12) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = dot(d1, d2), denom = a * e - b * b;
      s = denom > 1e-12 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const c1 = lerp3(p1, q1, s), c2 = lerp3(p2, q2, t);
  return { dist: len(sub(c1, c2)), c1, c2, s, t };
}

function sphereSphere(A, B) {
  const d = sub(A.center, B.center);
  const dist = len(d);
  const pen = A.r + B.r - dist;
  return {
    penetration: Math.max(pen, 0),
    separation: Math.max(-pen, 0),
    normal: dist < 1e-9 ? [0, 1, 0] : scale(d, 1 / dist),
    point: lerp3(A.center, B.center, 0.5),
  };
}

function sphereOBB(A, B) {
  const sd = signedDistPointOBB(A.center, B);
  const pen = A.r - sd.dist;
  return {
    penetration: Math.max(pen, 0),
    separation: Math.max(-pen, 0),
    normal: sd.normal,
    point: sd.closest,
  };
}

function capsuleSphere(A, B) {
  const cs = closestSegmentSegment(A.a, A.b, B.center, B.center);
  const pen = A.r + B.r - cs.dist;
  return {
    penetration: Math.max(pen, 0),
    separation: Math.max(-pen, 0),
    normal: cs.dist < 1e-9 ? [0, 1, 0] : norm(sub(cs.c1, cs.c2)),
    point: cs.c1,
  };
}

function capsuleCapsule(A, B) {
  const cs = closestSegmentSegment(A.a, A.b, B.a, B.b);
  const pen = A.r + B.r - cs.dist;
  return {
    penetration: Math.max(pen, 0),
    separation: Math.max(-pen, 0),
    normal: cs.dist < 1e-9 ? [0, 1, 0] : norm(sub(cs.c1, cs.c2)),
    point: cs.c1,
  };
}

function capsuleOBB(A, B) {
  // Minimiza a distância com sinal ao longo do eixo: amostragem densa +
  // refinamento local. Exato o bastante p/ proxy (erro < 1 mm típico) e
  // nunca satura quando o eixo já está dentro da caixa.
  const N = 48;
  let best = null, bestT = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const sd = signedDistPointOBB(lerp3(A.a, A.b, t), B);
    if (!best || sd.dist < best.dist) { best = sd; bestT = t; }
  }
  let lo = Math.max(0, bestT - 1 / N), hi = Math.min(1, bestT + 1 / N);
  for (let i = 0; i < 24; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    const d1 = signedDistPointOBB(lerp3(A.a, A.b, m1), B).dist;
    const d2 = signedDistPointOBB(lerp3(A.a, A.b, m2), B).dist;
    if (d1 < d2) hi = m2; else lo = m1;
  }
  const t = (lo + hi) / 2;
  const sd = signedDistPointOBB(lerp3(A.a, A.b, t), B);
  if (sd.dist < best.dist) best = sd;
  const pen = A.r - best.dist;
  return {
    penetration: Math.max(pen, 0),
    separation: Math.max(-pen, 0),
    normal: best.normal,
    point: best.closest,
  };
}

function obbOBB(A, B) {
  // SAT, 15 eixos (Ericson RTCD 4.4.1). Penetração = menor overlap;
  // separação = maior gap entre eixos (aproximação padrão do SAT).
  const axesA = A.axes || IDENTITY, axesB = B.axes || IDENTITY;
  const d = sub(A.center, B.center);
  const candidates = [];
  for (const ax of axesA) candidates.push(ax);
  for (const ax of axesB) candidates.push(ax);
  for (const a of axesA)
    for (const b of axesB) {
      const c = cross(a, b);
      if (len(c) > 1e-6) candidates.push(norm(c));
    }
  const radiusOn = (obb, axes, axis) =>
    obb.half[0] * Math.abs(dot(axes[0], axis)) +
    obb.half[1] * Math.abs(dot(axes[1], axis)) +
    obb.half[2] * Math.abs(dot(axes[2], axis));
  let minOverlap = Infinity, bestAxis = [1, 0, 0], maxGap = -Infinity;
  for (const axis of candidates) {
    const dist = Math.abs(dot(d, axis));
    const overlap = radiusOn(A, axesA, axis) + radiusOn(B, axesB, axis) - dist;
    if (overlap < 0) maxGap = Math.max(maxGap, -overlap);
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = axis; }
  }
  const normal = dot(bestAxis, d) < 0 ? scale(bestAxis, -1) : bestAxis;
  if (minOverlap < 0) {
    return { penetration: 0, separation: maxGap, normal, point: lerp3(A.center, B.center, 0.5) };
  }
  return {
    penetration: minOverlap,
    separation: 0,
    normal,
    point: lerp3(A.center, B.center, 0.5),
  };
}

function flip(r) {
  return { ...r, normal: scale(r.normal, -1) };
}

/** Colisão entre duas formas; normal = mover A para resolver. */
function collide(A, B) {
  const key = A.type + "|" + B.type;
  switch (key) {
    case "sphere|sphere": return sphereSphere(A, B);
    case "sphere|obb": return sphereOBB(A, B);
    case "obb|sphere": return flip(sphereOBB(B, A));
    case "capsule|sphere": return capsuleSphere(A, B);
    case "sphere|capsule": return flip(capsuleSphere(B, A));
    case "capsule|capsule": return capsuleCapsule(A, B);
    case "capsule|obb": return capsuleOBB(A, B);
    case "obb|capsule": return flip(capsuleOBB(B, A));
    case "obb|obb": return obbOBB(A, B);
    default: throw new Error(`fiscal: forma desconhecida ${key}`);
  }
}

/** Esfera envolvente p/ broadphase barato. */
function boundingSphere(shape) {
  if (shape.type === "sphere") return { center: shape.center, r: shape.r };
  if (shape.type === "capsule") {
    const c = lerp3(shape.a, shape.b, 0.5);
    return { center: c, r: len(sub(shape.b, shape.a)) / 2 + shape.r };
  }
  return { center: shape.center, r: Math.hypot(...shape.half) };
}

/** Pontos característicos p/ medir deslocamento entre amostras. */
function shapePoints(shape) {
  if (shape.type === "capsule") return [shape.a, shape.b];
  if (shape.type === "sphere") return [shape.center];
  const axes = shape.axes || IDENTITY;
  const pts = [shape.center];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1])
        pts.push(
          add(
            shape.center,
            add(
              add(scale(axes[0], sx * shape.half[0]), scale(axes[1], sy * shape.half[1])),
              scale(axes[2], sz * shape.half[2])
            )
          )
        );
  return pts;
}

module.exports = {
  add, sub, scale, dot, cross, len, norm, clamp, lerp3,
  IDENTITY, axesFromEuler, axesFromYaw,
  signedDistPointOBB, closestSegmentSegment,
  collide, boundingSphere, shapePoints,
};
