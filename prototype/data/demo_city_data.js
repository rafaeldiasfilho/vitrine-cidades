"use strict";
/* Demo city, categories and pharmacy duty rotation. All data fictional. */

var DEMO_CITY = {
  citySlug: "ibira-demo",
  cityName: "Ibirá",
  stateCode: "SP"
};

var DEMO_CATEGORIES = [
  { categorySlug: "lanchonetes", categoryName: "Lanchonetes", categoryEmoji: "🍔", categoryKind: "food" },
  { categorySlug: "comida-caseira", categoryName: "Comida caseira", categoryEmoji: "🍰", categoryKind: "food" },
  { categorySlug: "sorveterias", categoryName: "Sorveterias", categoryEmoji: "🍦", categoryKind: "food" },
  { categorySlug: "japonesa", categoryName: "Comida japonesa", categoryEmoji: "🍣", categoryKind: "food" },
  { categorySlug: "farmacias", categoryName: "Farmácias", categoryEmoji: "💊", categoryKind: "pharmacy" },
  { categorySlug: "beleza", categoryName: "Salão e beleza", categoryEmoji: "💇", categoryKind: "services" },
  { categorySlug: "oficinas", categoryName: "Oficinas e consertos", categoryEmoji: "🔧", categoryKind: "services" },
  { categorySlug: "varejo", categoryName: "Roupas e utilidades", categoryEmoji: "🛍️", categoryKind: "retail" }
];

/* Seletor de cidade (spec v1.1, seção 4.1): começa só com Ibirá; as outras cidades entram quando houver comércios nelas. */
var DEMO_CITY_OPTIONS = [
  { citySlug: "ibira-demo", cityName: "Ibirá", stateCode: "SP", isAvailable: true }
];

/* Roster of on-duty pharmacies (spec v1.1, 9.1): explicit dated periods with a named source, never inferred.
   The demo seeds one Monday-to-Sunday period per week through mid 2027; the source below is fictitious. */
var DEMO_DUTY_ROSTER_PHARMACY_ORDER = ["farmacia-central-demo", "farmacia-sao-bento-demo", "drogaria-da-praca-demo"];

function buildDemoDutyRosterEntries(firstMondayYear, firstMondayMonth, firstMondayDay, weeksCount) {
  var seededEntries = [];
  var weekIndex;
  for (weekIndex = 0; weekIndex < weeksCount; weekIndex += 1) {
    var weekStart = new Date(firstMondayYear, firstMondayMonth - 1, firstMondayDay + weekIndex * 7, 12, 0, 0);
    var weekEnd = new Date(firstMondayYear, firstMondayMonth - 1, firstMondayDay + weekIndex * 7 + 6, 12, 0, 0);
    seededEntries.push({
      pharmacySlug: DEMO_DUTY_ROSTER_PHARMACY_ORDER[weekIndex % DEMO_DUTY_ROSTER_PHARMACY_ORDER.length],
      startDate: formatDutyRosterIsoDate(weekStart), endDate: formatDutyRosterIsoDate(weekEnd)
    });
  }
  return seededEntries;
}

function formatDutyRosterIsoDate(anyDate) {
  var monthText = String(anyDate.getMonth() + 1).padStart(2, "0");
  var dayText = String(anyDate.getDate()).padStart(2, "0");
  return anyDate.getFullYear() + "-" + monthText + "-" + dayText;
}

/* Demo only: the roster counts as updated on the latest Monday, so the demo does not age into "roster too old". */
function findLatestMondayIso(anyDate) {
  var daysSinceMonday = (anyDate.getDay() + 6) % 7;
  return formatDutyRosterIsoDate(new Date(anyDate.getFullYear(), anyDate.getMonth(), anyDate.getDate() - daysSinceMonday, 12, 0, 0));
}

var DEMO_PHARMACY_DUTY_ROSTER = {
  sourceLabel: "escala de teste da associação de farmácias de Ibirá (dados fictícios)",
  responsibleName: "o apresentador da demonstração",
  updatedAtIso: findLatestMondayIso(new Date()),
  isConfirmed: true,
  entries: buildDemoDutyRosterEntries(2026, 11, 9, 34)
};

/* "Escolhas da cidade": picked by hand, never paid; a pick whose shop leaves the app is dropped. */
var DEMO_CITY_PICKS = [
  { pickTitle: "Bolo de cenoura da Dona Cida", pickNote: "sai do forno no meio da manhã", businessSlug: "doces-da-dona-cida-demo" },
  { pickTitle: "Casquinha na praça, depois da missa", pickNote: "a Geladinho abre às 13h", businessSlug: "sorveteria-geladinho-demo" },
  { pickTitle: "Combinado de sábado no Sushi Hana", pickNote: "dá para duas pessoas", businessSlug: "sushi-hana-demo" },
  { pickTitle: "X-salada do Trevo", pickNote: "na chapa desde 2009", businessSlug: "lanchonete-do-trevo-demo" }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { DEMO_CITY: DEMO_CITY, DEMO_CATEGORIES: DEMO_CATEGORIES, DEMO_CITY_OPTIONS: DEMO_CITY_OPTIONS, DEMO_PHARMACY_DUTY_ROSTER: DEMO_PHARMACY_DUTY_ROSTER, buildDemoDutyRosterEntries: buildDemoDutyRosterEntries, DEMO_CITY_PICKS: DEMO_CITY_PICKS };
}
