"use strict";
/* Bug 05/12 (Revisor de telas): o smoke_flow fixava "quarta, 20h" de Brasília, mas o navegador ficava em UTC no CI e via 23h.
   Passava por sorte (a lanchonete fecha 23h30). Todo contexto do teste tem de estar no fuso de Brasília. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("regressão: o teste de fumaça abre o navegador no fuso de Brasília", () => {
  const smokeSource = fs.readFileSync(path.join(__dirname, "..", "tools", "smoke_flow.js"), "utf8");
  assert.match(smokeSource, /timezoneId: "America\/Sao_Paulo"/);
  const contextCalls = smokeSource.match(/browser\.newContext\([^)]*\)/g) || [];
  assert.ok(contextCalls.length >= 2, "celular e computador");
  contextCalls.forEach((contextCall) => assert.match(contextCall, /BRAZIL_CONTEXT/, contextCall));
  assert.match(smokeSource, /getHours\(\) === 20/, "o próprio fluxo confere a hora vista pela página");
});
