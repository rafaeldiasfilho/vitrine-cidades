"use strict";
/* Trust from facts, not stars (research of 07/12): since when, who makes it, where it delivers, licence, Google reviews.
   Plus the store's price promise and the "what you pay" rules for merchants. Pure, no DOM. */

var STORE_TRUST_MAX_NEIGHBORHOODS = 4;

/* "a", "a e b", "a, b e c". */
function joinPortugueseList(listItems) {
  var cleanItems = (listItems || []).filter(function (listItem) { return typeof listItem === "string" && listItem.trim(); });
  if (cleanItems.length <= 1) { return cleanItems.join(""); }
  return cleanItems.slice(0, -1).join(", ") + " e " + cleanItems[cleanItems.length - 1];
}

/* "15:00" → "15h", "14:30" → "14h30"; anything else → "". */
function formatClockAsShortLabel(clockText) {
  var clockMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(clockText || ""));
  if (!clockMatch) { return ""; }
  return Number(clockMatch[1]) + "h" + (clockMatch[2] === "00" ? "" : clockMatch[2]);
}

function buildStoreTrustFacts(business, referenceDate) {
  var storeFacts = business && business.storeFacts;
  if (!storeFacts || !(referenceDate instanceof Date)) { return { code: "ERROR_NO_STORE_FACTS", facts: [] }; }
  var trustFacts = [];
  var currentYear = referenceDate.getFullYear();
  if (Number.isInteger(storeFacts.sinceYear) && storeFacts.sinceYear > 1900 && storeFacts.sinceYear <= currentYear) {
    var yearsOpen = currentYear - storeFacts.sinceYear;
    trustFacts.push({ factKind: "since", factLabel: "Na cidade desde " + storeFacts.sinceYear, factDetail: yearsOpen >= 2 ? yearsOpen + " anos atendendo" : "" });
  }
  /* The owner's name and role only show when the owner said yes (LGPD): the default is to hide them. */
  if (storeFacts.ownerConsented === true && typeof storeFacts.ownerName === "string" && storeFacts.ownerName.trim()) {
    trustFacts.push({ factKind: "owner", factLabel: "Quem faz: " + storeFacts.ownerName.trim(), factDetail: storeFacts.ownerRole || "" });
  }
  /* Only where it delivers; a pickup-only shop already shows its address. */
  if (business.deliveryAvailable === true && Array.isArray(storeFacts.neighborhoods) && storeFacts.neighborhoods.length > 0) {
    var shownAreas = storeFacts.neighborhoods.slice(0, STORE_TRUST_MAX_NEIGHBORHOODS);
    var hiddenCount = storeFacts.neighborhoods.length - shownAreas.length;
    if (hiddenCount > 0) { shownAreas.push("mais " + hiddenCount); }
    trustFacts.push({ factKind: "area", factLabel: "Entrega em " + joinPortugueseList(shownAreas), factDetail: "" });
  }
  var ordersUntilLabel = formatClockAsShortLabel(storeFacts.ordersUntilClock);
  if (ordersUntilLabel) { trustFacts.push({ factKind: "orders", factLabel: "Encomendas até as " + ordersUntilLabel, factDetail: "para o dia seguinte" }); }
  if (typeof storeFacts.licenseText === "string" && storeFacts.licenseText.trim()) {
    trustFacts.push({ factKind: "license", factLabel: storeFacts.licenseText.trim(), factDetail: "" });
  }
  if (storeFacts.hasGoogleReviews === true) {
    trustFacts.push({ factKind: "reviews", factLabel: "Ver avaliações no Google", factDetail: "a nota fica lá, não aqui" });
  }
  return { code: trustFacts.length > 0 ? "SUCCESS_FACTS_BUILT" : "ERROR_NO_STORE_FACTS", facts: trustFacts };
}

/* The seal on the store page. "Sem taxa do app" is always true (the Vitrine never charges the customer);
   "mesmo preço do balcão" is the store's own promise, so it shows only when the store made it. */
function buildStorePricePromise(business) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS", promiseItems: [] }; }
  var promiseItems = [];
  if (business.samePriceAsCounter === true) { promiseItems.push("Mesmo preço do balcão"); }
  promiseItems.push("Sem taxa do app");
  return {
    code: "SUCCESS_PROMISE_BUILT", promiseItems: promiseItems,
    detailText: (business.samePriceAsCounter === true ? "O preço aqui é o mesmo da loja. " : "") +
      "O Vitrine não cobra nada de você e não desconta nada da loja. Entrega e pedido mínimo quem combina é a própria loja."
  };
}

/* "What you pay" (#/o-que-voce-paga): verifiable rules instead of the worn-out "taxa zero" slogan. */
var WHAT_YOU_PAY_RULES = [
  { ruleTitle: "Valor fixo por mês, em reais", ruleText: "Você sabe o valor antes de começar. Não existe porcentagem sobre pedido." },
  { ruleTitle: "Nada sai das suas vendas", ruleText: "O cliente paga direto para você: Pix, dinheiro ou cartão. A gente nunca toca no dinheiro." },
  { ruleTitle: "O cliente é seu", ruleText: "O pedido chega no seu WhatsApp, com o nome e o número do cliente. Ninguém fica preso na plataforma." },
  { ruleTitle: "Sem exclusividade", ruleText: "Pode continuar em qualquer outro app ou atender só pelo balcão." },
  { ruleTitle: "Nada ligado sem você pedir", ruleText: "Nenhum destaque, desconto ou anúncio entra na sua loja sem você escolher." },
  { ruleTitle: "Aviso de 30 dias", ruleText: "Se alguma regra ou valor mudar, você fica sabendo pelo menos 30 dias antes." },
  { ruleTitle: "Seus números são seus", ruleText: "Pedidos e cliques do painel vêm junto, sem custo extra." },
  { ruleTitle: "Sai quando quiser", ruleText: "Cancela a qualquer momento, sem multa." }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { joinPortugueseList: joinPortugueseList, formatClockAsShortLabel: formatClockAsShortLabel,
    buildStoreTrustFacts: buildStoreTrustFacts, buildStorePricePromise: buildStorePricePromise,
    WHAT_YOU_PAY_RULES: WHAT_YOU_PAY_RULES, STORE_TRUST_MAX_NEIGHBORHOODS: STORE_TRUST_MAX_NEIGHBORHOODS };
}
