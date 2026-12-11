"use strict";
/* Lógica pura do Revisor de telas (tools/screen_patrol.js): lista de telas, chave dos toques, gravidade e relatório em pt-BR.
   Sem navegador aqui, para os testes de node rodarem sem Playwright. */

var PATROL_SEVERITY_ORDER = ["grave", "medio", "leve"];
var PATROL_SEVERITY_LABELS = { grave: "Grave", medio: "Médio", leve: "Leve" };

/* Cada achado tem um tipo fixo; o tipo decide a gravidade, para o relatório não depender de quem escreveu a checagem. */
var PATROL_FINDING_KINDS = {
  page_error: { severity: "grave", label: "Erro de JavaScript na página" },
  console_error: { severity: "grave", label: "Erro no console" },
  blank_screen: { severity: "grave", label: "Tela em branco" },
  error_fallback: { severity: "grave", label: "Tela de \"Algo deu errado\"" },
  broken_text: { severity: "grave", label: "Texto quebrado (undefined, NaN, null…)" },
  failed_request: { severity: "medio", label: "Arquivo que não carregou" },
  broken_image: { severity: "medio", label: "Imagem quebrada" },
  page_overflow: { severity: "medio", label: "Página mais larga que a tela (rola para o lado)" },
  off_screen: { severity: "medio", label: "Elemento saindo da tela" },
  covered_target: { severity: "medio", label: "Botão coberto por outro elemento" },
  click_failed: { severity: "medio", label: "Não deu para tocar" },
  dialog_opened: { severity: "medio", label: "Abriu um alerta do navegador" },
  dead_click: { severity: "leve", label: "Toque que não fez nada visível" },
  clipped_text: { severity: "leve", label: "Texto cortado" },
  small_target: { severity: "leve", label: "Botão pequeno demais para o dedo" },
  unnamed_control: { severity: "leve", label: "Botão ou campo sem nome para leitor de tela" },
  duplicate_id: { severity: "leve", label: "id repetido na página" }
};

/* Telas visitadas. setup roda dentro da página antes de desenhar (nome de uma receita em PATROL_SETUP_SCRIPTS). */
function buildPatrolScenarios(demoData) {
  var scenarios = [
    { scenarioId: "inicio", hash: "#/", title: "Início" },
    { scenarioId: "buscar", hash: "#/buscar", title: "Buscar (vazio)" },
    { scenarioId: "buscar-trevo", hash: "#/buscar/trevo", title: "Buscar \"trevo\"" },
    { scenarioId: "buscar-sem-resultado", hash: "#/buscar/zzzz", title: "Buscar sem resultado" },
    { scenarioId: "buscar-remedio", hash: "#/buscar/dipirona", title: "Buscar remédio (não pode mostrar preço)" },
    { scenarioId: "farmacias", hash: "#/farmacias", title: "Farmácias de plantão" },
    { scenarioId: "gestor", hash: "#/gestor", title: "Painel do gestor da cidade" },
    { scenarioId: "carrinho-vazio", hash: "#/carrinho", title: "Carrinho vazio" },
    { scenarioId: "carrinho-cheio", hash: "#/carrinho", title: "Carrinho com itens", setup: "cartWithItems" },
    { scenarioId: "pedido-gerado", hash: "#/pedido-gerado", title: "Pedido gerado", setup: "generatedOrder" },
    { scenarioId: "pedido-gerado-sem-pedido", hash: "#/pedido-gerado", title: "Pedido gerado sem pedido (link direto)" },
    { scenarioId: "sacola-tres-lojas", hash: "#/carrinho", title: "Sacola com três lojas (uma fechada)", setup: "cartWithTwoStores" },
    { scenarioId: "enviar-pedidos", hash: "#/enviar", title: "Enviar pedidos (lanchonete e farmácia)", setup: "sendBatch" },
    { scenarioId: "enviar-whatsapp-loja", hash: "#/pedido-gerado/farmacia-central-demo", title: "Mensagem de WhatsApp de uma loja do envio", setup: "sendBatch" },
    { scenarioId: "enviar-sem-pedido", hash: "#/enviar", title: "Enviar pedidos sem nada (link direto)" },
    { scenarioId: "meus-pedidos", hash: "#/meus-pedidos", title: "Meus pedidos", setup: "appOrders" },
    { scenarioId: "meus-pedidos-vazio", hash: "#/meus-pedidos", title: "Meus pedidos vazio" },
    { scenarioId: "pedido-em-preparacao", hash: "#/pedido/ANAB", title: "Acompanhar pedido em preparação", setup: "appOrders" },
    { scenarioId: "pedido-entregue", hash: "#/pedido/ANAC", title: "Pedido entregue (pedir de novo)", setup: "appOrders" },
    { scenarioId: "pedido-nao-achado", hash: "#/pedido/ZZZZ", title: "Pedido que não está no aparelho" },
    { scenarioId: "dono-caixa-de-pedidos", hash: "#/dono/lanchonete-do-trevo-demo", title: "Painel do dono com pedidos pelo app", setup: "appOrders" },
    { scenarioId: "seu-comercio", hash: "#/seu-comercio", title: "Seu comércio" },
    { scenarioId: "divulgar", hash: "#/divulgar", title: "Divulgar (folheto)" },
    { scenarioId: "planos", hash: "#/planos", title: "Planos" },
    { scenarioId: "o-que-a-loja-paga", hash: "#/o-que-voce-paga", title: "O que a loja paga" },
    { scenarioId: "painel", hash: "#/painel", title: "Painel do comerciante" },
    { scenarioId: "aparencia", hash: "#/aparencia", title: "Aparência da loja" },
    { scenarioId: "administrador", hash: "#/administrador", title: "Administrador" },
    { scenarioId: "loja-inexistente", hash: "#/loja/nao-existe", title: "Loja que não existe" },
    { scenarioId: "categoria-inexistente", hash: "#/categoria/nao-existe", title: "Categoria que não existe" },
    { scenarioId: "rota-desconhecida", hash: "#/qualquer-coisa", title: "Endereço desconhecido" },
    { scenarioId: "rota-malformada", hash: "#/loja/%E0%A4%A", title: "Endereço malformado" }
  ];
  (demoData.categories || []).forEach(function (category) {
    scenarios.push({ scenarioId: "categoria-" + category.categorySlug, hash: "#/categoria/" + category.categorySlug, title: "Categoria " + category.categoryName });
  });
  (demoData.businesses || []).forEach(function (business) {
    scenarios.push({ scenarioId: "loja-" + business.businessSlug, hash: "#/loja/" + business.businessSlug, title: "Loja " + business.businessName });
    scenarios.push({ scenarioId: "dono-" + business.businessSlug, hash: "#/dono/" + business.businessSlug, title: "Painel do dono — " + business.businessName });
  });
  return scenarios;
}

/* Combinações de aparelho e tema. Toques só no claro: o escuro muda cor, não comportamento. */
var PATROL_VARIANTS = [
  { variantId: "celular-claro", label: "Celular, claro", device: "iPhone 13", colorScheme: "light", clickEverything: true },
  { variantId: "celular-escuro", label: "Celular, escuro", device: "iPhone 13", colorScheme: "dark", clickEverything: false },
  { variantId: "computador-claro", label: "Computador, claro", viewport: { width: 1440, height: 900 }, colorScheme: "light", clickEverything: true },
  { variantId: "computador-escuro", label: "Computador, escuro", viewport: { width: 1440, height: 900 }, colorScheme: "dark", clickEverything: false }
];

/* O mesmo botão aparece em várias telas (barra de baixo, voltar…): tocar uma vez por aparelho basta. */
function buildClickTargetKey(targetInfo) {
  var textPart = String(targetInfo.text || "").replace(/\s+/g, " ").trim().slice(0, 40);
  var hrefPart = targetInfo.href ? String(targetInfo.href).replace(/^.*?(#.*)$/, "$1") : "";
  return [targetInfo.tag || "", targetInfo.id || "", (targetInfo.classes || []).slice(0, 2).join("."), targetInfo.dataAttributes || "", hrefPart, textPart].join("|");
}

/* Junta achados iguais (mesmo tipo, mesmo alvo, mesmo detalhe) que aparecem em várias telas ou aparelhos. */
function groupPatrolFindings(findings) {
  var groupsByKey = {};
  var groupOrder = [];
  findings.forEach(function (finding) {
    var groupKey = [finding.kind, finding.target || "", finding.detail || ""].join("¦");
    if (!groupsByKey[groupKey]) {
      var kindInfo = PATROL_FINDING_KINDS[finding.kind] || { severity: "leve", label: finding.kind };
      groupsByKey[groupKey] = { kind: finding.kind, severity: kindInfo.severity, label: kindInfo.label, target: finding.target || "", detail: finding.detail || "",
        places: [], screenshots: [] };
      groupOrder.push(groupKey);
    }
    var group = groupsByKey[groupKey];
    var placeText = finding.variantLabel + " · " + finding.scenarioTitle + (finding.action ? " · depois de tocar em " + finding.action : "");
    if (group.places.indexOf(placeText) === -1) { group.places.push(placeText); }
    if (finding.screenshot && group.screenshots.indexOf(finding.screenshot) === -1) { group.screenshots.push(finding.screenshot); }
  });
  return groupOrder.map(function (groupKey) { return groupsByKey[groupKey]; }).sort(function (left, right) {
    return PATROL_SEVERITY_ORDER.indexOf(left.severity) - PATROL_SEVERITY_ORDER.indexOf(right.severity) || right.places.length - left.places.length;
  });
}

function countFindingsBySeverity(groupedFindings) {
  var counts = { grave: 0, medio: 0, leve: 0 };
  groupedFindings.forEach(function (group) { counts[group.severity] = (counts[group.severity] || 0) + 1; });
  return counts;
}

/* Relatório curto em Markdown: resumo, depois cada achado com onde aconteceu. Cabe no resumo do GitHub Actions. */
function buildPatrolReportMarkdown(runInfo, groupedFindings) {
  var counts = countFindingsBySeverity(groupedFindings);
  var lines = [
    "# Revisor de telas — relatório",
    "",
    "Rodado em " + runInfo.finishedAtText + " · " + runInfo.screenCount + " telas × " + runInfo.variantCount + " combinações (celular/computador, claro/escuro) · " +
      runInfo.clickCount + " toques · " + runInfo.screenshotCount + " capturas.",
    "",
    "**" + counts.grave + " graves · " + counts.medio + " médios · " + counts.leve + " leves**",
    ""
  ];
  if (!groupedFindings.length) { lines.push("Nenhum problema encontrado. 🎉"); return lines.join("\n") + "\n"; }
  PATROL_SEVERITY_ORDER.forEach(function (severity) {
    var severityGroups = groupedFindings.filter(function (group) { return group.severity === severity; });
    if (!severityGroups.length) { return; }
    lines.push("## " + PATROL_SEVERITY_LABELS[severity] + " (" + severityGroups.length + ")", "");
    severityGroups.forEach(function (group, groupIndex) {
      var titleText = group.label + (group.target ? ": `" + group.target.replace(/`/g, "'") + "`" : "");
      lines.push((groupIndex + 1) + ". **" + titleText + "**" + (group.detail ? " — " + group.detail : ""));
      var shownPlaces = group.places.slice(0, 4);
      lines.push("   - Onde: " + shownPlaces.join("; ") + (group.places.length > shownPlaces.length ? " (e mais " + (group.places.length - shownPlaces.length) + ")" : ""));
      if (group.screenshots.length) { lines.push("   - Captura: " + group.screenshots[0]); }
    });
    lines.push("");
  });
  return lines.join("\n") + "\n";
}

/* Código de saída: no modo estrito (--estrito) qualquer achado grave falha o CI; no normal só relata. */
function decidePatrolExitCode(groupedFindings, isStrict) {
  if (!isStrict) { return 0; }
  return groupedFindings.some(function (group) { return group.severity === "grave"; }) ? 1 : 0;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PATROL_FINDING_KINDS: PATROL_FINDING_KINDS, PATROL_VARIANTS: PATROL_VARIANTS, buildPatrolScenarios: buildPatrolScenarios,
    buildClickTargetKey: buildClickTargetKey, groupPatrolFindings: groupPatrolFindings, countFindingsBySeverity: countFindingsBySeverity,
    buildPatrolReportMarkdown: buildPatrolReportMarkdown, decidePatrolExitCode: decidePatrolExitCode
  };
}
