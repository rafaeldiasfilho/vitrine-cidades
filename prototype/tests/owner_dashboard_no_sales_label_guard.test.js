"use strict";
/* Bug 09/12 (comparação com a Especificação Mestra v1.1, aceita pelo dono): o painel do dono chamava os números de
   "Vendas" ("Vendas de hoje", "% das olhadas viraram venda"). Como o pedido termina fora do app, a especificação
   (seções 7.6 e 10.8) proíbe chamar clique ou pedido de venda: o painel diz "pedido entregue" e explica a conta. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("regressão: o painel do dono não chama nenhum número de venda", () => {
  ["src/screen_owner_dashboard.js", "src/screen_home.js", "src/plan_showcase_logic.js"].forEach((relativePath) => {
    assert.doesNotMatch(readProjectFile(relativePath).replace("não são venda", ""), /\bvend(a|as|eu)\b/i, relativePath);
  });
});

test("regressão: o caixa de hoje explica que só conta pedido marcado como entregue", () => {
  const dashboard = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(dashboard, /Pedidos entregues hoje/);
  assert.match(dashboard, /Visita, clique e WhatsApp aberto não são venda/);
});
