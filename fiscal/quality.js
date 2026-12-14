"use strict";
/**
 * fiscal/quality.js — preset de luz/material da casa + checagens de cor.
 * Origem: research-B-qualidade.md (2026-12-13). O "lavado" do HyperFrames
 * tinha 5 causas; ACES dessatura low-poly estilizado, Khronos Neutral
 * preserva a cor autoral. Preset é CANDIDATO p/ A/B em still a 360px,
 * não verdade — decidir olhando, com a mesma cena.
 */
const { contrastRatio } = require("./fiscal");

const HOUSE_LIGHTING = {
  variantA: { // Neutral — candidato principal p/ low-poly
    toneMapping: "NeutralToneMapping", exposure: 1.05,
    hemi: { sky: 0xbcd8ff, ground: 0x5a4632, intensity: 0.55 },
    key: { color: 0xfff1d6, intensity: 2.6, position: [6, 10, 4] },
    fill: { color: 0xa8c8ff, intensity: 0.35, position: [-6, 4, -2] },
    ambient: 0,
  },
  variantB: { // ACES + paleta pré-saturada — comparação
    toneMapping: "ACESFilmicToneMapping", exposure: 1.1,
    hemi: { sky: 0xbcd8ff, ground: 0x5a4632, intensity: 0.45 },
    key: { color: 0xfff1d6, intensity: 3.0, position: [6, 10, 4] },
    fill: { color: 0xa8c8ff, intensity: 0.3, position: [-6, 4, -2] },
    ambient: 0,
  },
  material: { roughness: 0.92, metalness: 0, flatShading: true },
  shadow: { mapSize: 1024, bias: -0.0005, normalBias: 0.03, type: "PCFShadowMap" },
  blobShadow: { opacity: 0.34, scale: 1.2 },
};

/**
 * Aplica o preset numa cena Three.js (browser ou headless).
 * THREE é passado de fora — a biblioteca não depende de three.
 * Retorna { key, fill, hemi } para ajuste fino por cena.
 */
function applyHouseLighting(THREE, renderer, scene, variant = "variantA") {
  const p = HOUSE_LIGHTING[variant];
  if (!p) throw new Error(`quality: variante desconhecida ${variant}`);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // three antigo (ex.: r149 vendorizado) não tem NeutralToneMapping:
  // cai para ACES e avisa no retorno, nunca quebra a cena.
  const toneMappingUsed = THREE[p.toneMapping] != null ? p.toneMapping : "ACESFilmicToneMapping";
  renderer.toneMapping = THREE[toneMappingUsed];
  renderer.toneMappingExposure = p.exposure;
  if (renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE[HOUSE_LIGHTING.shadow.type];
  }
  const hemi = new THREE.HemisphereLight(p.hemi.sky, p.hemi.ground, p.hemi.intensity);
  const key = new THREE.DirectionalLight(p.key.color, p.key.intensity);
  key.position.set(...p.key.position);
  key.castShadow = true;
  key.shadow.mapSize.set(HOUSE_LIGHTING.shadow.mapSize, HOUSE_LIGHTING.shadow.mapSize);
  key.shadow.bias = HOUSE_LIGHTING.shadow.bias;
  key.shadow.normalBias = HOUSE_LIGHTING.shadow.normalBias;
  const fill = new THREE.DirectionalLight(p.fill.color, p.fill.intensity);
  fill.position.set(...p.fill.position);
  scene.add(hemi, key, fill);
  return { hemi, key, fill, toneMappingUsed, threeRevision: THREE.REVISION };
}

function houseMaterial(THREE, color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color, ...HOUSE_LIGHTING.material, ...extra,
  });
}

/** Textura de cor tem que ser sRGB; mapa de dados fica linear. */
function markColorTexture(texture, THREE) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Luminância relativa WCAG de uma cor hex. */
function luminance(c) {
  const n = typeof c === "number" ? c : parseInt(String(c).replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/**
 * Separação herói×fundo por valor (gate proposto ΔL ≥ ~0.10 ≈ 25/255).
 * Se precisa da cor para separar, a 360px não separa.
 */
function valueSeparation(heroColor, bgColor) {
  const delta = Math.abs(luminance(heroColor) - luminance(bgColor));
  return { delta, ok: delta >= 0.1, contrast: contrastRatio(heroColor, bgColor) };
}

/** Comandos de QC pós-render (ffmpeg já instalado na VM). */
function mediaQcCommands(file) {
  return [
    `ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -show_entries format=duration,size -of default=noprint_wrappers=1 "${file}"`,
    `ffmpeg -i "${file}" -vf "blackdetect=d=0.1:pix_th=0.10,freezedetect=n=-60dB:d=0.5" -an -f null -`,
    `ffmpeg -i "${file}" -af loudnorm=print_format=json -f null -`,
  ];
}

module.exports = {
  HOUSE_LIGHTING, applyHouseLighting, houseMaterial,
  markColorTexture, luminance, valueSeparation, mediaQcCommands,
};
