"use strict";
/* Product view: tapping a product's picture (menu row, Trevo's lanche do dia, Dona Cida's shelf) opens it big.
   Clean on purpose, and there to make the shop's product look its best (Rafael, 2026-12-05): the page behind blurs under a
   light veil, the photo comes in big and settles from a slight zoom, then the name, a large price and the true details
   that make it tempting (shop, section, ready time, extras). No dark stage, beam or turning; unlike the flying sushi plate.
   Back button, Esc, ✕ and the backdrop close it. With reduced motion it simply appears. */

var SPOTLIGHT_OPEN_GUARD_SELECTOR = ".product-spotlight, .dish-dialog, .sheet-overlay";

/* The picture as the shop dressed it in the ad editor (photo, backdrop, seal, caption); emoji on its backdrop otherwise. */
function buildSpotlightPictureHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  var frameName = adView && adView.frame ? adView.frame : "square";
  return '<div class="spotlight-media ad-frame-' + frameName + '">' + buildProductAdPictureHtml(adView, "stage") + "</div>";
}

function openProductSpotlight(business, menuProduct, originElement, onOrder) {
  if (!menuProduct || document.querySelector(SPOTLIGHT_OPEN_GUARD_SELECTOR)) { return; } /* a double tap opens one view */
  var prefersReducedMotion = readPrefersReducedMotion();
  var orderButton = describeSpotlightOrderButton(menuProduct);
  var spotlightElement = document.createElement("div");
  spotlightElement.className = "product-spotlight";
  spotlightElement.setAttribute("role", "dialog");
  spotlightElement.setAttribute("aria-modal", "true");
  spotlightElement.setAttribute("aria-labelledby", "spotlight-title");
  spotlightElement.setAttribute("style", buildStoreColorStyle(business));
  var details = buildSpotlightPresentation(resolveMerchantPlan(business).planName, business, menuProduct);
  var factsHtml = details.facts.length ? '<ul class="spotlight-facts">' + details.facts.map(function (factText) { return "<li>" + escapeHtmlText(factText) + "</li>"; }).join("") + "</ul>" : "";
  var addonsHtml = details.addons.length ? '<div class="spotlight-addons"><p class="spotlight-addons-title">Dá para incrementar</p><ul>' +
    details.addons.map(function (addon) { return "<li><span>" + escapeHtmlText(addon.addonName) + '</span><span class="spotlight-addon-price">+ ' + formatPriceCentsAsBRL(addon.priceCents) + "</span></li>"; }).join("") +
    (details.moreAddonCount > 0 ? '<li class="spotlight-addon-more">e mais ' + details.moreAddonCount + "</li>" : "") + "</ul></div>" : "";
  spotlightElement.innerHTML = '<div class="spotlight-backdrop"></div>' +
    '<div class="spotlight-card spotlight-tier-' + details.tier + (menuProduct.soldOut === true ? " is-sold-out" : "") + '">' +
    buildSpotlightPictureHtml(business, menuProduct) +
    '<button type="button" class="spotlight-close" aria-label="Fechar"><span aria-hidden="true">✕</span></button>' +
    '<div class="spotlight-body">' +
    (details.eyebrow ? '<p class="spotlight-eyebrow">' + escapeHtmlText(details.eyebrow) + "</p>" : "") +
    '<h2 class="spotlight-title" id="spotlight-title">' + escapeHtmlText(menuProduct.productName) + "</h2>" +
    (menuProduct.productDescription ? '<p class="spotlight-description">' + escapeHtmlText(menuProduct.productDescription) + "</p>" : "") +
    factsHtml + addonsHtml +
    '<div class="spotlight-buy"><p class="spotlight-price"><span class="spotlight-price-label">Preço</span>' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</p>" +
    '<button type="button" class="primary-button spotlight-order"' + (orderButton.isDisabled ? " disabled" : "") + ">" + orderButton.buttonLabel + "</button></div></div></div>";
  var previouslyFocusedElement = document.activeElement;
  document.body.appendChild(spotlightElement);
  document.body.classList.add("sheet-open");
  var isClosing = false;
  var openedAtMs = Date.now();
  var historyEntry = attachModalHistoryEntry(function () { isClosing = true; removeSpotlight(); });
  window.requestAnimationFrame(function () { spotlightElement.classList.add("is-shown"); });

  function removeSpotlight() {
    document.removeEventListener("keydown", handleKeydown);
    window.removeEventListener("hashchange", closeAtOnce);
    spotlightElement.remove();
    if (!document.querySelector(SPOTLIGHT_OPEN_GUARD_SELECTOR)) { document.body.classList.remove("sheet-open"); }
  }
  function dismissSpotlight(afterClose) {
    if (isClosing) { return; }
    isClosing = true;
    function finishClose() {
      removeSpotlight();
      if (typeof afterClose === "function") { historyEntry.release(afterClose); return; }
      historyEntry.release();
      if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === "function" && document.body.contains(previouslyFocusedElement)) { previouslyFocusedElement.focus({ preventScroll: true }); }
    }
    if (prefersReducedMotion || afterClose) { finishClose(); return; }
    spotlightElement.classList.remove("is-shown");
    spotlightElement.classList.add("is-closing");
    window.setTimeout(finishClose, 180);
  }
  function closeAtOnce() { isClosing = true; historyEntry.drop(); removeSpotlight(); }
  function handleKeydown(keyEvent) {
    if (keyEvent.key === "Escape") { keyEvent.preventDefault(); dismissSpotlight(); return; }
    if (keyEvent.key !== "Tab") { return; }
    var focusableElements = Array.prototype.slice.call(spotlightElement.querySelectorAll("button:not([disabled])"));
    var targetIndex = pickFocusTrapTargetIndex(focusableElements.length, focusableElements.indexOf(document.activeElement), keyEvent.shiftKey);
    if (targetIndex < 0) { return; }
    keyEvent.preventDefault();
    focusableElements[targetIndex].focus();
  }
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("hashchange", closeAtOnce);
  spotlightElement.querySelector(".spotlight-backdrop").addEventListener("click", function () {
    if (!isBackdropTapTooSoon(openedAtMs, Date.now())) { dismissSpotlight(); }
  });
  spotlightElement.querySelector(".spotlight-close").addEventListener("click", function () { dismissSpotlight(); });
  spotlightElement.querySelector(".spotlight-close").focus({ preventScroll: true });
  spotlightElement.querySelector(".spotlight-order").addEventListener("click", function () {
    if (isClosing || orderButton.isDisabled) { return; }
    dismissSpotlight(function () {
      if (typeof onOrder === "function") { onOrder(); return; }
      openProductSheet(business, menuProduct);
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { openProductSpotlight: openProductSpotlight, SPOTLIGHT_OPEN_GUARD_SELECTOR: SPOTLIGHT_OPEN_GUARD_SELECTOR };
}
