"use strict";
/* Product view: tapping a product's picture (menu row, Trevo's lanche do dia, Dona Cida's shelf) opens it big.
   Clean on purpose, and there to make the shop's product look its best (Rafael, 2026-12-05): the page behind blurs under a
   light veil, the photo comes in big and settles from a slight zoom, then the name, a large price and the true details
   that make it tempting (shop, section, ready time, extras). No dark stage, beam or turning; unlike the flying sushi plate.
   Back button, Esc, ✕ and the backdrop close it. With reduced motion it simply appears. */

var SPOTLIGHT_OPEN_GUARD_SELECTOR = ".product-spotlight, .dish-dialog, .sheet-overlay";

/* The picture as the shop dressed it in the ad editor (photo, backdrop, seal, caption); emoji on its backdrop otherwise.
   Grátis gets only a small tile with the emoji beside the name: no big stage, seal or caption. */
function buildSpotlightPictureHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  if (resolveMerchantPlan(business).planName === "free") {
    return '<div class="spotlight-mini" aria-hidden="true"><span class="spotlight-mini-tile">' + (adView && adView.productEmoji ? adView.productEmoji : "🍽️") + "</span></div>";
  }
  var frameName = adView && adView.frame ? adView.frame : "square";
  return '<div class="spotlight-media ad-frame-' + frameName + '">' + buildProductAdPictureHtml(adView, "stage") + "</div>";
}

/* Pro: the extras as chips that can be ticked here; the order sheet opens with them ticked. */
function buildSpotlightAddonsHtml(details) {
  if (!details.addons.length) { return ""; }
  var moreHtml = details.moreAddonCount > 0 ? '<p class="spotlight-addon-more">e mais ' + details.moreAddonCount + " no pedido</p>" : "";
  if (!details.canPickAddons) { return ""; }
  return '<div class="spotlight-addons"><p class="spotlight-addons-title">Dá para incrementar</p><div class="spotlight-addon-chips" role="group" aria-label="Adicionais">' +
    details.addons.map(function (addon, addonIndex) {
      return '<button type="button" class="spotlight-addon-chip" data-spotlight-addon="' + addonIndex + '" aria-pressed="false">' +
        '<span class="spotlight-addon-check" aria-hidden="true"></span>' + escapeHtmlText(addon.addonName) +
        '<span class="spotlight-addon-price">+ ' + formatPriceCentsAsBRL(addon.priceCents) + "</span></button>";
    }).join("") + "</div>" + moreHtml + "</div>";
}

/* Pro: "Mais da loja", other products to jump to without closing. */
function buildSpotlightMoreHtml(business, details) {
  if (!details.moreFromShop.length) { return ""; }
  return '<div class="spotlight-more"><p class="spotlight-addons-title">Mais da ' + escapeHtmlText(business.businessName) + '</p><div class="spotlight-more-row">' +
    details.moreFromShop.map(function (productSlug) {
      var otherProduct = findMenuProductBySlug(business, productSlug);
      if (!otherProduct) { return ""; }
      return '<button type="button" class="spotlight-more-item" data-spotlight-more="' + escapeHtmlText(productSlug) + '">' +
        '<span class="spotlight-more-picture">' + buildProductAdPictureHtml(resolveProductAd(business, otherProduct), "thumb") + "</span>" +
        '<span class="spotlight-more-name">' + escapeHtmlText(otherProduct.productName) + "</span>" +
        '<span class="spotlight-more-price">' + formatPriceCentsAsBRL(otherProduct.priceCents) + "</span></button>";
    }).join("") + "</div></div>";
}

/* Positions of the shown extras in the product's own list, so the order sheet ticks the same ones. */
function mapSpotlightAddonsToProductIndexes(menuProduct, shownAddons, selectedIndexes) {
  var productAddons = Array.isArray(menuProduct.addons) ? menuProduct.addons : [];
  var productIndexes = [];
  selectedIndexes.forEach(function (shownIndex) {
    var shownAddon = shownAddons[shownIndex];
    if (!shownAddon) { return; }
    var productIndex = productAddons.findIndex(function (addon) { return addon && typeof addon.addonName === "string" && addon.addonName.trim() === shownAddon.addonName; });
    if (productIndex !== -1 && productIndexes.indexOf(productIndex) === -1) { productIndexes.push(productIndex); }
  });
  return productIndexes;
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
  spotlightElement.classList.add("product-spotlight-" + details.tier);
  var factsHtml = details.facts.length ? '<ul class="spotlight-facts">' + details.facts.map(function (factText) { return "<li>" + escapeHtmlText(factText) + "</li>"; }).join("") + "</ul>" : "";
  var selectedAddonIndexes = [];
  spotlightElement.innerHTML = '<div class="spotlight-backdrop"></div>' +
    '<div class="spotlight-card spotlight-tier-' + details.tier + (menuProduct.soldOut === true ? " is-sold-out" : "") + '">' +
    buildSpotlightPictureHtml(business, menuProduct) +
    '<button type="button" class="spotlight-close" aria-label="Fechar"><span aria-hidden="true">✕</span></button>' +
    '<div class="spotlight-body">' +
    (details.eyebrow ? '<p class="spotlight-eyebrow">' + escapeHtmlText(details.eyebrow) + "</p>" : "") +
    '<h2 class="spotlight-title" id="spotlight-title">' + escapeHtmlText(menuProduct.productName) + "</h2>" +
    (menuProduct.productDescription ? '<p class="spotlight-description">' + escapeHtmlText(menuProduct.productDescription) + "</p>" : "") +
    factsHtml + buildSpotlightAddonsHtml(details) +
    '<div class="spotlight-buy"><p class="spotlight-price"><span class="spotlight-price-label">' + (details.canPickAddons ? "Total" : "Preço") + "</span>" +
    '<span class="spotlight-price-value" aria-live="polite">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span></p>" +
    '<button type="button" class="primary-button spotlight-order store-accent-button" style="' + buildStoreAccentStyle(business) + '"' + (orderButton.isDisabled ? " disabled" : "") + ">" + orderButton.buttonLabel + "</button></div>" +
    buildSpotlightMoreHtml(business, details) + "</div></div>";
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
  spotlightElement.querySelectorAll("[data-spotlight-addon]").forEach(function (chipButton) {
    chipButton.addEventListener("click", function () {
      var shownIndex = Number(chipButton.getAttribute("data-spotlight-addon"));
      var position = selectedAddonIndexes.indexOf(shownIndex);
      if (position === -1) { selectedAddonIndexes.push(shownIndex); } else { selectedAddonIndexes.splice(position, 1); }
      chipButton.setAttribute("aria-pressed", String(position === -1));
      spotlightElement.querySelector(".spotlight-price-value").textContent = formatPriceCentsAsBRL(calculateSpotlightTotalCents(menuProduct.priceCents, details.addons, selectedAddonIndexes));
    });
  });
  spotlightElement.querySelectorAll("[data-spotlight-more]").forEach(function (moreButton) {
    moreButton.addEventListener("click", function () {
      if (isClosing) { return; }
      var otherProduct = findMenuProductBySlug(business, moreButton.getAttribute("data-spotlight-more"));
      if (!otherProduct) { return; }
      dismissSpotlight(function () { openProductSpotlight(business, otherProduct, originElement, onOrder); });
    });
  });
  spotlightElement.querySelector(".spotlight-order").addEventListener("click", function () {
    if (isClosing || orderButton.isDisabled) { return; }
    var preselectedAddonIndexes = mapSpotlightAddonsToProductIndexes(menuProduct, details.addons, selectedAddonIndexes);
    dismissSpotlight(function () {
      if (typeof onOrder === "function") { onOrder(); return; }
      openProductSheet(business, menuProduct, { preselectedAddonIndexes: preselectedAddonIndexes });
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { openProductSpotlight: openProductSpotlight, SPOTLIGHT_OPEN_GUARD_SELECTOR: SPOTLIGHT_OPEN_GUARD_SELECTOR };
}
