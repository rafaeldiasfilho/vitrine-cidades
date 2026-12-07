"use strict";
/* Store page pieces from the research of 07/12: the price seal, "Quem faz" facts, owner tags on products and
   the "Sobrou hoje" card. Rules live in store_trust_logic.js and owner_daily_logic.js. */

/* Line icons in the same stroke style as the store facts (no emoji). */
var TRUST_FACT_ICONS = {
  since: '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/></svg>',
  owner: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
  area: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  orders: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  license: '<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7Z"/><path d="M10 12h5M10 16h5"/></svg>',
  reviews: '<svg viewBox="0 0 24 24"><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6Z"/></svg>'
};

function buildStorePromiseSealHtml(business) {
  var promiseResult = buildStorePricePromise(business);
  if (promiseResult.code !== "SUCCESS_PROMISE_BUILT") { return ""; }
  return '<div class="price-promise"><p class="price-promise-line"><span class="price-promise-mark" aria-hidden="true">✓</span>' +
    escapeHtmlText(promiseResult.promiseItems.join(" · ")) +
    '<button type="button" class="link-button price-promise-more" aria-expanded="false" aria-controls="price-promise-detail">Como assim?</button></p>' +
    '<p class="price-promise-detail" id="price-promise-detail" hidden>' + escapeHtmlText(promiseResult.detailText) +
    ' <a href="#/o-que-voce-paga">O que a loja paga</a></p></div>';
}

function buildStoreTrustHtml(business) {
  var trustResult = buildStoreTrustFacts(business, new Date());
  if (trustResult.code !== "SUCCESS_FACTS_BUILT") { return ""; }
  return '<section class="store-trust" aria-labelledby="store-trust-title"><h2 class="section-heading" id="store-trust-title">Quem está por trás</h2>' +
    '<ul class="store-trust-list">' + trustResult.facts.map(function (trustFact) {
      var factBody = '<span class="store-trust-icon" aria-hidden="true">' + (TRUST_FACT_ICONS[trustFact.factKind] || "") + "</span>" +
        '<span class="store-trust-text"><span class="store-trust-label">' + escapeHtmlText(trustFact.factLabel) + "</span>" +
        (trustFact.factDetail ? '<span class="store-trust-detail">' + escapeHtmlText(trustFact.factDetail) + "</span>" : "") + "</span>";
      if (trustFact.factKind === "reviews") {
        return '<li><button type="button" class="store-trust-fact store-trust-reviews" data-google-reviews>' + factBody + "</button></li>";
      }
      return '<li class="store-trust-fact">' + factBody + "</li>";
    }).join("") + "</ul></section>";
}

function buildOwnerTagsHtml(business, menuProduct) {
  var tagsResult = resolveProductOwnerTags(menuProduct, readMadeTodayIsoDate(business.businessSlug, menuProduct.productSlug), new Date());
  return tagsResult.tags.map(function (ownerTag) {
    return ' <span class="info-tag owner-tag owner-tag-' + ownerTag.tagKind + '">' + escapeHtmlText(ownerTag.tagLabel) + "</span>";
  }).join("");
}

function buildOwnerTagsFootnoteHtml(business) {
  var hasAllergenTags = (business.menuSections || []).some(function (menuSection) {
    return menuSection.products.some(function (menuProduct) { return menuProduct.ownerTags && Array.isArray(menuProduct.ownerTags.allergens) && menuProduct.ownerTags.allergens.length > 0; });
  });
  if (!hasAllergenTags) { return ""; }
  return '<div class="demo-footer-note owner-tags-note">As etiquetas (alergênicos, porções, "feito hoje") são informadas pela loja. Tem alergia? Confirme no WhatsApp antes de pedir.</div>';
}

function buildLeftoverCardHtml(business) {
  var offerResult = resolveLeftoverOfferNow(business);
  if (offerResult.code === "SUCCESS_OFFER_SOLD_OUT") {
    return '<section class="leftover-card leftover-card-out"><p class="leftover-kicker">Sobrou hoje</p><p class="leftover-title">Acabou por hoje. Amanhã tem mais.</p></section>';
  }
  if (offerResult.code !== "SUCCESS_OFFER_ACTIVE") { return ""; }
  var leftoverOffer = offerResult.offer;
  var priceText = formatPriceCentsAsBRL(leftoverOffer.priceCents);
  var messageResult = buildLeftoverWhatsappMessage(business.businessName, leftoverOffer, offerResult.pickupUntilLabel, priceText);
  return '<section class="leftover-card" aria-labelledby="leftover-title"><p class="leftover-kicker">Sobrou hoje</p>' +
    '<h2 class="leftover-title" id="leftover-title">Sacola do fim do dia · <span class="price-tag">' + priceText + "</span></h2>" +
    '<p class="leftover-content">' + escapeHtmlText(leftoverOffer.contentText) + "</p>" +
    '<p class="leftover-meta"><strong>' + leftoverOffer.quantityLeft + (leftoverOffer.quantityLeft === 1 ? " sacola" : " sacolas") +
    "</strong> · retire até as " + escapeHtmlText(offerResult.pickupUntilLabel) + " · a loja guarda para você</p>" +
    '<button type="button" class="primary-button leftover-want-button" aria-expanded="false" aria-controls="leftover-message">Quero uma</button>' +
    '<div class="leftover-message" id="leftover-message" hidden><p class="muted-text">Vai assim para o WhatsApp da loja:</p>' +
    '<div class="whatsapp-bubble">' + escapeHtmlText(messageResult.messageText || "").replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>") + "</div>" +
    buildLeftoverSendHtml(messageResult.messageText || "") + "</div></section>";
}

/* Demo: never the store's fictitious number; only the presenter's own test number, else copy. */
function buildLeftoverSendHtml(messageText) {
  var demoNumber = typeof readStoredDemoWhatsappNumber === "function" ? readStoredDemoWhatsappNumber() : "";
  var linkResult = demoNumber ? buildWhatsappShareLink(demoNumber, messageText) : { code: "ERROR_NO_DEMO_NUMBER" };
  if (linkResult.code === "SUCCESS_LINK_BUILT") {
    return '<a class="primary-button whatsapp-send-button" href="' + escapeHtmlText(linkResult.linkUrl) + '" target="_blank" rel="noopener">Enviar no WhatsApp de teste</a>';
  }
  return '<button type="button" class="ghost-button leftover-copy-button" data-leftover-copy="' + escapeHtmlText(messageText) + '">Copiar mensagem</button>' +
    '<p class="muted-text leftover-demo-note">No app de verdade, este botão abre o WhatsApp da loja.</p>';
}

function wireStoreTrust(screenRootElement, business) {
  var promiseButton = screenRootElement.querySelector(".price-promise-more");
  if (promiseButton) {
    promiseButton.addEventListener("click", function () {
      var detailElement = screenRootElement.querySelector("#price-promise-detail");
      detailElement.hidden = !detailElement.hidden;
      promiseButton.setAttribute("aria-expanded", String(!detailElement.hidden));
    });
  }
  var reviewsButton = screenRootElement.querySelector("[data-google-reviews]");
  if (reviewsButton) {
    reviewsButton.addEventListener("click", function () { showToastMessage("No app de verdade, abre as avaliações desta loja no Google."); });
  }
  var wantButton = screenRootElement.querySelector(".leftover-want-button");
  if (wantButton) {
    wantButton.addEventListener("click", function () {
      var messageElement = screenRootElement.querySelector("#leftover-message");
      messageElement.hidden = !messageElement.hidden;
      wantButton.setAttribute("aria-expanded", String(!messageElement.hidden));
    });
  }
  var copyButton = screenRootElement.querySelector("[data-leftover-copy]");
  if (copyButton) {
    copyButton.addEventListener("click", function () {
      copyTextWithClipboardApi(navigator.clipboard, copyButton.getAttribute("data-leftover-copy")).then(function (copyResult) {
        showToastMessage(copyResult.code === "SUCCESS_TEXT_COPIED" ? "Mensagem copiada." : "Não deu para copiar. Selecione o texto e copie.");
      });
    });
  }
}
