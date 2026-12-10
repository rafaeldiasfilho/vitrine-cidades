"use strict";
/* Horário confiável (Especificação Mestra v1.1, seção 6): só o toque do dono confirma; as telas mostram o estado certo. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

test("a lógica dos estados carrega antes do estado do dono e do roteador", () => {
  const scriptPaths = [...readProjectFile("index.html").matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
  const order = (scriptName) => scriptPaths.indexOf("src/" + scriptName);
  assert.ok(order("operating_status_logic.js") !== -1);
  assert.ok(order("business_hours_logic.js") < order("operating_status_logic.js"));
  assert.ok(order("operating_status_logic.js") < order("owner_daily_state.js"));
  assert.ok(order("owner_daily_state.js") < order("app_router.js"));
});

test("regressão: abrir ou redesenhar o painel não confirma o funcionamento; só o clique no botão", () => {
  const ownerDaily = readProjectFile("src/screen_owner_daily.js");
  const confirmCalls = ownerDaily.match(/confirmBusinessOperatingToday\(/g) || [];
  assert.equal(confirmCalls.length, 1);
  assert.match(ownerDaily, /#operating-confirm-button"\)\.addEventListener\("click", function \(\) \{\n    var resultCode = confirmBusinessOperatingToday\(/);
  assert.doesNotMatch(readProjectFile("src/owner_daily_state.js"), /confirmBusinessOperatingToday\([^)]*\);\s*\n\s*(applyStored|\})/);
});

test("a lista, a placa da porta e a página da loja usam o estado de confiança, nunca só 'aberto'", () => {
  const router = readProjectFile("src/app_router.js");
  assert.match(router, /openStatus\.operating = resolveOperatingState\(/);
  assert.match(router, /operating\.chipText/);
  assert.doesNotMatch(router, /chip-open">aberto</);
  assert.match(readProjectFile("src/screen_business_page.js"), /buildOperatingNoticeHtml\(openStatus, business\)/);
  assert.match(readProjectFile("src/business_hours_logic.js"), /confirmado hoje/);
});
