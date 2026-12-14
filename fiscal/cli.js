#!/usr/bin/env node
"use strict";
/**
 * Uso: node fiscal/cli.js <cena.js> [--json]
 * A cena exporta build() -> fiscal já montado (ou { fiscal }).
 * Exit 0 = aprovado, 1 = erro real, 2 = uso errado.
 */
const path = require("path");

const file = process.argv[2];
if (!file) {
  console.error("uso: node fiscal/cli.js <cena.js> [--json]");
  process.exit(2);
}
const mod = require(path.resolve(file));
const fiscal = typeof mod.build === "function" ? mod.build() : mod.fiscal || mod;
if (!fiscal || typeof fiscal.run !== "function") {
  console.error("a cena precisa exportar build() retornando um fiscal");
  process.exit(2);
}
const result = fiscal.run();
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(fiscal.format(result));
}
process.exit(result.ok ? 0 : 1);
