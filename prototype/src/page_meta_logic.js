"use strict";
/* Page title, description and the shop's structured data (SEO checklist from the reference reels, 07/12). While the app
   lives on #/ addresses Google sees one page, so this does not rank anything yet: it gives every screen its own tab
   title and description now, and leaves the shop card (schema.org) ready for the day each shop gets a real address.
   The structured data stays off while the shops are made up (PAGE_META_PUBLISH_STRUCTURED_DATA). Pure, no DOM. */

var PAGE_META_PUBLISH_STRUCTURED_DATA = false; /* turn on only with real shops and real addresses (see the SEO plan) */
var PAGE_META_DESCRIPTION_MAX_CHARS = 155;
var PAGE_META_DEFAULT_DESCRIPTION = "Cardápio, horário e pedido pelo WhatsApp das lanchonetes, comida caseira, sorveterias e farmácias. Demonstração com comércios inventados.";

function trimMetaText(rawText, maxChars) {
  var cleanText = String(rawText == null ? "" : rawText).replace(/\s+/g, " ").trim();
  return cleanText.length > maxChars ? cleanText.slice(0, maxChars - 1).replace(/\s+\S*$/, "") + "…" : cleanText;
}

function endWithPeriod(sentenceText) {
  return /[.!?…]$/.test(sentenceText) ? sentenceText : sentenceText + ".";
}

var PAGE_META_FIXED_TITLES = {
  buscar: "Buscar", farmacias: "Farmácia de plantão", carrinho: "Sacola", "seu-comercio": "Seu comércio aqui",
  divulgar: "Divulgar a loja", planos: "Planos", "o-que-voce-paga": "O que a loja paga", enviar: "Enviar pedidos", "meus-pedidos": "Meus pedidos", pedido: "Acompanhar pedido", sugerir: "Sugerir um estabelecimento", gestor: "Painel do gestor da cidade", painel: "Painel do comerciante", aparencia: "Aparência da loja", "pedido-gerado": "Pedido pronto"
};

/* Title and description for a screen. context: { cityName, business (for loja), category (for categoria) }. */
function buildPageMeta(routeName, context) {
  var safeContext = context || {};
  var cityName = trimMetaText(safeContext.cityName, 40) || "sua cidade";
  var siteName = "Vitrine de " + cityName;
  var homeTitle = siteName + ": os comércios da cidade no celular";
  if (routeName === "loja" && safeContext.business) {
    var business = safeContext.business;
    var isPharmacy = business.categorySlug === "farmacias";
    var shopLine = endWithPeriod(trimMetaText(business.shortDescription, 90));
    var whatYouFind = isPharmacy ? "Horário, telefone e plantão." : "Cardápio, horário e pedido pelo WhatsApp.";
    return {
      code: "SUCCESS_META_BUILT",
      title: trimMetaText(business.businessName, 60) + " em " + cityName + " · Vitrine",
      description: trimMetaText((shopLine === "." ? "" : shopLine + " ") + whatYouFind, PAGE_META_DESCRIPTION_MAX_CHARS)
    };
  }
  if (routeName === "categoria" && safeContext.category) {
    var categoryName = trimMetaText(safeContext.category.categoryName, 40);
    return { code: "SUCCESS_META_BUILT", title: categoryName + " em " + cityName + " · Vitrine", description: trimMetaText(categoryName + " de " + cityName + " num lugar só: quem está aberto agora, cardápio e horário.", PAGE_META_DESCRIPTION_MAX_CHARS) };
  }
  if (PAGE_META_FIXED_TITLES[routeName]) {
    return { code: "SUCCESS_META_BUILT", title: PAGE_META_FIXED_TITLES[routeName] + " · " + siteName, description: PAGE_META_DEFAULT_DESCRIPTION };
  }
  return { code: "SUCCESS_META_BUILT", title: homeTitle, description: PAGE_META_DEFAULT_DESCRIPTION };
}

var STRUCTURED_DATA_TYPE_BY_CATEGORY = { lanchonetes: "FastFoodRestaurant", "comida-caseira": "Bakery", sorveterias: "IceCreamShop", japonesa: "Restaurant", farmacias: "Pharmacy" };
var STRUCTURED_DATA_DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

/* schema.org card of a shop ("say who the business is"): type, name, address, phone and opening hours. */
function buildStoreStructuredData(business, city, pageUrl) {
  if (!business || !business.businessName) { return { code: "ERROR_NO_BUSINESS" }; }
  var safeCity = city || {};
  var openingHours = [];
  Object.keys(STRUCTURED_DATA_DAY_NAMES).forEach(function (dayKey) {
    var turns = business.weeklyHours && Array.isArray(business.weeklyHours[dayKey]) ? business.weeklyHours[dayKey] : [];
    turns.forEach(function (turnPair) {
      if (!Array.isArray(turnPair) || !/^\d\d:\d\d$/.test(turnPair[0]) || !/^\d\d:\d\d$/.test(turnPair[1])) { return; }
      openingHours.push({ "@type": "OpeningHoursSpecification", dayOfWeek: STRUCTURED_DATA_DAY_NAMES[dayKey], opens: turnPair[0], closes: turnPair[1] });
    });
  });
  var card = {
    "@context": "https://schema.org",
    "@type": STRUCTURED_DATA_TYPE_BY_CATEGORY[business.categorySlug] || "LocalBusiness",
    name: String(business.businessName),
    address: { "@type": "PostalAddress", addressLocality: safeCity.cityName || "", addressRegion: safeCity.stateCode || "", addressCountry: "BR" }
  };
  if (business.shortDescription) { card.description = String(business.shortDescription); }
  if (business.addressLine) { card.address.streetAddress = String(business.addressLine); }
  if (/^\d{12,13}$/.test(String(business.whatsappNumber || ""))) { card.telephone = "+" + business.whatsappNumber; }
  if (openingHours.length) { card.openingHoursSpecification = openingHours; }
  if (pageUrl) { card.url = String(pageUrl); }
  return { code: "SUCCESS_STRUCTURED_DATA_BUILT", structuredData: card };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PAGE_META_PUBLISH_STRUCTURED_DATA: PAGE_META_PUBLISH_STRUCTURED_DATA, PAGE_META_DESCRIPTION_MAX_CHARS: PAGE_META_DESCRIPTION_MAX_CHARS,
    buildPageMeta: buildPageMeta, buildStoreStructuredData: buildStoreStructuredData
  };
}
