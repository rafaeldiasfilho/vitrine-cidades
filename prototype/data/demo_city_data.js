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
  { categorySlug: "beleza", categoryName: "Salão e beleza", categoryEmoji: "💇", categoryKind: "services" }
];

/* Seletor de cidade (spec v1.1, seção 4.1): começa só com Ibirá; as outras cidades entram quando houver comércios nelas. */
var DEMO_CITY_OPTIONS = [
  { citySlug: "ibira-demo", cityName: "Ibirá", stateCode: "SP", isAvailable: true }
];

/* Weekly rotation: each pharmacy covers Monday through Sunday, in order. */
var DEMO_PHARMACY_DUTY_ROTATION = {
  anchorMondayDate: "2026-11-09",
  periodDays: 7,
  pharmacySlugsInOrder: ["farmacia-central-demo", "farmacia-sao-bento-demo", "drogaria-da-praca-demo"]
};

/* "Escolhas da cidade": picked by hand, never paid; a pick whose shop leaves the app is dropped. */
var DEMO_CITY_PICKS = [
  { pickTitle: "Bolo de cenoura da Dona Cida", pickNote: "sai do forno no meio da manhã", businessSlug: "doces-da-dona-cida-demo" },
  { pickTitle: "Casquinha na praça, depois da missa", pickNote: "a Geladinho abre às 13h", businessSlug: "sorveteria-geladinho-demo" },
  { pickTitle: "Combinado de sábado no Sushi Hana", pickNote: "dá para duas pessoas", businessSlug: "sushi-hana-demo" },
  { pickTitle: "X-salada do Trevo", pickNote: "na chapa desde 2009", businessSlug: "lanchonete-do-trevo-demo" }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { DEMO_CITY: DEMO_CITY, DEMO_CATEGORIES: DEMO_CATEGORIES, DEMO_CITY_OPTIONS: DEMO_CITY_OPTIONS, DEMO_PHARMACY_DUTY_ROTATION: DEMO_PHARMACY_DUTY_ROTATION, DEMO_CITY_PICKS: DEMO_CITY_PICKS };
}
