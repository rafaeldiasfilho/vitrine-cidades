"use strict";
const test = require("node:test");
const assert = require("node:assert");
const patrolLogic = require("../tools/screen_patrol_logic.js");

const demoData = {
  categories: [{ categorySlug: "lanchonetes", categoryName: "Lanchonetes" }],
  businesses: [{ businessSlug: "lanchonete-do-trevo-demo", businessName: "Lanchonete do Trevo" }]
};

test("revisor visita as telas fixas, cada categoria e cada loja com o painel do dono", () => {
  const scenarios = patrolLogic.buildPatrolScenarios(demoData);
  const hashes = scenarios.map((scenario) => scenario.hash);
  ["#/", "#/buscar", "#/farmacias", "#/carrinho", "#/pedido-gerado", "#/planos", "#/painel", "#/divulgar", "#/seu-comercio",
    "#/categoria/lanchonetes", "#/loja/lanchonete-do-trevo-demo", "#/dono/lanchonete-do-trevo-demo"].forEach((expectedHash) => {
    assert.ok(hashes.includes(expectedHash), "falta " + expectedHash);
  });
  const scenarioIds = scenarios.map((scenario) => scenario.scenarioId);
  assert.strictEqual(new Set(scenarioIds).size, scenarioIds.length, "ids de cena repetidos sobrescrevem capturas");
});

test("revisor roda no celular e no computador, nos dois temas, e só toca nos temas claros", () => {
  const variantIds = patrolLogic.PATROL_VARIANTS.map((variant) => variant.variantId);
  assert.deepStrictEqual(variantIds, ["celular-claro", "celular-escuro", "computador-claro", "computador-escuro"]);
  assert.ok(patrolLogic.PATROL_VARIANTS.find((variant) => variant.variantId === "computador-claro").viewport.width >= 960);
  assert.deepStrictEqual(patrolLogic.PATROL_VARIANTS.filter((variant) => variant.clickEverything).map((variant) => variant.colorScheme), ["light", "light"]);
});

test("chave do toque é a mesma para o mesmo botão em telas diferentes e muda com o texto", () => {
  const navTab = { tag: "a", id: "", classes: ["nav-tab"], dataAttributes: "data-route-name=cart", href: "file:///x/index.html#/carrinho", text: "Carrinho" };
  assert.strictEqual(patrolLogic.buildClickTargetKey(navTab), patrolLogic.buildClickTargetKey({ ...navTab, href: "#/carrinho", text: " Carrinho \n" }));
  assert.notStrictEqual(patrolLogic.buildClickTargetKey(navTab), patrolLogic.buildClickTargetKey({ ...navTab, text: "Início" }));
});

test("achados iguais em telas diferentes viram um só, graves primeiro", () => {
  const grouped = patrolLogic.groupPatrolFindings([
    { kind: "clipped_text", target: "h2", variantLabel: "Celular, claro", scenarioTitle: "Início" },
    { kind: "page_error", detail: "x is not defined", variantLabel: "Celular, claro", scenarioTitle: "Loja A" },
    { kind: "page_error", detail: "x is not defined", variantLabel: "Computador, claro", scenarioTitle: "Loja A", action: "botão \"+\"" }
  ]);
  assert.strictEqual(grouped.length, 2);
  assert.strictEqual(grouped[0].severity, "grave");
  assert.strictEqual(grouped[0].places.length, 2);
  assert.match(grouped[0].places[1], /depois de tocar em botão "\+"/);
});

test("relatório em pt-BR conta por gravidade e diz quando não há nada", () => {
  const runInfo = { finishedAtText: "05/12/2026", screenCount: 3, variantCount: 4, clickCount: 10, screenshotCount: 12 };
  const emptyReport = patrolLogic.buildPatrolReportMarkdown(runInfo, []);
  assert.match(emptyReport, /0 graves · 0 médios · 0 leves/);
  assert.match(emptyReport, /Nenhum problema encontrado/);
  const grouped = patrolLogic.groupPatrolFindings([{ kind: "broken_image", target: "assets/x.jpg", variantLabel: "Celular, claro", scenarioTitle: "Início", screenshot: "capturas/a.png" }]);
  const report = patrolLogic.buildPatrolReportMarkdown(runInfo, grouped);
  assert.match(report, /## Médio \(1\)/);
  assert.match(report, /Imagem quebrada: `assets\/x\.jpg`/);
  assert.match(report, /Captura: capturas\/a\.png/);
});

test("só o modo estrito falha, e só com achado grave", () => {
  const graveOnly = patrolLogic.groupPatrolFindings([{ kind: "blank_screen", variantLabel: "a", scenarioTitle: "b" }]);
  const lightOnly = patrolLogic.groupPatrolFindings([{ kind: "small_target", variantLabel: "a", scenarioTitle: "b" }]);
  assert.strictEqual(patrolLogic.decidePatrolExitCode(graveOnly, false), 0);
  assert.strictEqual(patrolLogic.decidePatrolExitCode(graveOnly, true), 1);
  assert.strictEqual(patrolLogic.decidePatrolExitCode(lightOnly, true), 0);
});
