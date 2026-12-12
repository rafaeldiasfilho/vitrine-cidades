"use strict";
/* Hash routing, shared render helpers, toast, cart badge. Loads last. */

/* The person's motion preference, read once per render; plan logic gets it as a parameter to stay pure. */
function readPrefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function escapeHtmlText(anyText) {
  return String(anyText == null ? "" : anyText)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function getAllDemoBusinesses() {
  return DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES, DEMO_SERVICE_BUSINESSES, DEMO_RETAIL_BUSINESSES);
}

function findDemoBusinessBySlug(businessSlug) {
  return getAllDemoBusinesses().find(function (business) { return business.businessSlug === businessSlug; }) || null;
}

function findDemoCategoryBySlug(categorySlug) {
  return DEMO_CATEGORIES.find(function (category) { return category.categorySlug === categorySlug; }) || null;
}

/* Open/closed for display: hours, plus the on-duty pharmacy of the week, plus the five trust states
   (operating_status_logic.js: confirmed today, usual hours, closed by notice, closed by hours, no information).
   Orders still follow the hours only. */
function getBusinessOpenStatusNow(business) {
  var referenceDate = new Date();
  var openStatus = getBusinessOpenStatus(business.weeklyHours, referenceDate);
  if (Array.isArray(business.pharmacyProducts)) {
    openStatus = applyDutyToOpenStatus(openStatus, business.businessSlug, DEMO_PHARMACY_DUTY_ROSTER, referenceDate);
  }
  openStatus.operating = resolveOperatingState(business, openStatus, readOperatingConfirmation(business.businessSlug), referenceDate);
  return openStatus;
}

function buildOpenStatusChipHtml(business) {
  var openStatus = getBusinessOpenStatusNow(business);
  var operating = openStatus.operating;
  var chipClass = operating.stateKind === "confirmed_open" || operating.stateKind === "on_duty" ? "chip-open"
    : operating.stateKind === "usual_unconfirmed" ? "chip-usual" : "chip-closed";
  return '<span class="status-chip ' + chipClass + '">' + escapeHtmlText(operating.chipText) + "</span>";
}

function buildStoreColorStyle(business) {
  var colorPattern = /^#[0-9A-Fa-f]{6}$/;
  var gradient = Array.isArray(business.coverGradient) ? business.coverGradient : [];
  var firstColor = colorPattern.test(gradient[0]) ? gradient[0] : "#FFE2A8";
  var secondColor = colorPattern.test(gradient[1]) ? gradient[1] : firstColor;
  return "--cover-a:" + firstColor + ";--cover-b:" + secondColor + ";--paint:" + pickFacadePaintColor(business);
}

/* A shop card: a strip in its brand's colours (no more striped awning), its emoji, name and status. */
function buildBusinessRowHtml(business) {
  var deliveryText = business.deliveryAvailable ? "entrega " + describeDeliveryFee(business.deliveryFeeCents).feeText : "só retirada";
  if (Array.isArray(business.serviceSections)) { deliveryText = describeServiceRequestKind(business).listLabel; } /* service shop: no delivery, no pickup */
  if (Array.isArray(business.catalogSections)) { deliveryText = "pergunte pelo WhatsApp"; } /* retail: no stock in real time, no delivery promise */
  return '<a class="storefront" href="#/loja/' + escapeHtmlText(business.businessSlug) + '" style="' + buildStoreColorStyle(business) + '">' +
    buildStoreBrandStripHtml(business) + '<span class="storefront-body">' +
    '<span class="business-row-emoji store-color-fill" aria-hidden="true">' + business.coverEmoji + "</span>" +
    "<span><span class=\"business-row-name\">" + escapeHtmlText(business.businessName) + "</span>" +
    '<span class="business-row-meta">' + escapeHtmlText(business.shortDescription) + "</span>" +
    '<span class="business-row-meta">' + buildOpenStatusChipHtml(business) + " " + escapeHtmlText(deliveryText) + "</span></span></span></a>";
}

/* A row of storefronts: the main street of the town. */
function buildStorefrontStreetHtml(businesses) {
  return '<div class="storefront-street">' + businesses.map(buildBusinessRowHtml).join("") + "</div>";
}

function showToastMessage(messageText) {
  var toastElement = document.getElementById("toast-message");
  toastElement.textContent = messageText;
  toastElement.classList.add("toast-visible");
  window.clearTimeout(showToastMessage.hideTimerId);
  showToastMessage.hideTimerId = window.setTimeout(function () { toastElement.classList.remove("toast-visible"); }, 2600);
}

/* Rolling digits for money values (adapted from the NumberFlow prompt, no library): screen readers get the plain text. */
function buildRollingNumberHtml(valueText) {
  var charactersHtml = valueText.split("").map(function (character) {
    if (character < "0" || character > "9") { return '<span class="rolling-char">' + escapeHtmlText(character) + "</span>"; }
    var stackHtml = "0123456789".split("").map(function (digit) { return "<span>" + digit + "</span>"; }).join("");
    return '<span class="rolling-digit"><span class="rolling-digit-stack" style="transform:translateY(-' + (Number(character) * 1.2) + 'em)">' + stackHtml + "</span></span>";
  }).join("");
  return '<span class="visually-hidden rolling-number-text">' + escapeHtmlText(valueText) + "</span>" +
    '<span class="rolling-number" aria-hidden="true" data-rolling-shape="' + escapeHtmlText(valueText.replace(/[0-9]/g, "0")) + '">' + charactersHtml + "</span>";
}

function updateRollingNumber(hostElement, valueText) {
  if (!hostElement) { return; }
  var rollingElement = hostElement.querySelector(".rolling-number");
  if (!rollingElement || rollingElement.getAttribute("data-rolling-shape") !== valueText.replace(/[0-9]/g, "0")) {
    hostElement.innerHTML = buildRollingNumberHtml(valueText); /* different number of digits: swap without rolling */
    return;
  }
  /* Direction cue (21st ikas animated-number reference): the total leans up when it grows and down when it shrinks. */
  var previousText = hostElement.querySelector(".rolling-number-text").textContent;
  var rollDirection = compareRollingValues(previousText, valueText);
  if (rollDirection) {
    rollingElement.setAttribute("data-roll", rollDirection);
    window.clearTimeout(rollingElement.rollTimer);
    rollingElement.rollTimer = window.setTimeout(function () { rollingElement.removeAttribute("data-roll"); }, 650);
  }
  hostElement.querySelector(".rolling-number-text").textContent = valueText;
  var digitStacks = rollingElement.querySelectorAll(".rolling-digit-stack");
  var digitIndex = 0;
  valueText.split("").forEach(function (character) {
    if (character < "0" || character > "9") { return; }
    digitStacks[digitIndex].style.transform = "translateY(-" + (Number(character) * 1.2) + "em)";
    digitIndex += 1;
  });
}

/* The bag on the cart tab hops once when an item goes in (adapted from the animated-icons prompt). */
function bumpCartTab() {
  var cartTabElement = document.querySelector('.nav-tab[data-route-name="cart"]');
  if (!cartTabElement || readPrefersReducedMotion()) { return; }
  cartTabElement.classList.remove("cart-bump");
  void cartTabElement.offsetWidth;
  cartTabElement.classList.add("cart-bump");
  window.setTimeout(function () { cartTabElement.classList.remove("cart-bump"); }, 700);
}

/* One pill slides between bottom tabs (adapted from the discrete-tabs prompt); hidden when no tab is current. */
function placeNavigationPill() {
  var navElement = document.querySelector(".bottom-navigation");
  var pillElement = navElement && navElement.querySelector(".nav-pill");
  if (!pillElement) { return; }
  var activeTab = navElement.querySelector('.nav-tab[aria-current="page"]');
  navElement.classList.toggle("nav-has-active", Boolean(activeTab));
  if (activeTab) { pillElement.style.transform = "translateX(" + (activeTab.offsetLeft + (activeTab.offsetWidth - 56) / 2) + "px)"; }
  if (!navElement.classList.contains("nav-pill-ready")) {
    window.requestAnimationFrame(function () { navElement.classList.add("nav-pill-ready"); });
  }
}
window.addEventListener("resize", placeNavigationPill);

function hideToastMessage() {
  var toastElement = document.getElementById("toast-message");
  window.clearTimeout(showToastMessage.hideTimerId);
  if (toastElement) { toastElement.classList.remove("toast-visible"); }
}

function updateCartBadgeCount() {
  var badgeElement = document.getElementById("nav-cart-badge");
  var itemsCount = countCartItems(CURRENT_CART_STATE);
  badgeElement.textContent = String(itemsCount);
  badgeElement.classList.toggle("badge-visible", itemsCount > 0);
  var badgeSpokenElement = document.getElementById("nav-cart-count-text");
  if (badgeSpokenElement) { badgeSpokenElement.textContent = itemsCount > 0 ? ", " + itemsCount + (itemsCount === 1 ? " item" : " itens") : ""; }
  if (typeof refreshDesktopCartPanel === "function") { refreshDesktopCartPanel(); }
  refreshCartBar();
}

/* "Ver sacola" bar above the tabs (buildCartBarView in desktop_layout_logic.js decides when it shows). */
function refreshCartBar() {
  var barElement = document.getElementById("cart-bar");
  if (!barElement) { return; }
  var screenRootElement = document.getElementById("screen-root");
  var routeName = screenRootElement ? screenRootElement.getAttribute("data-route-name") : "inicio";
  /* Same total as the bag's footer (Dona Lurdes 12/12: the bar said R$ 95 and the bag R$ 55): open shops only, delivery included. */
  var bagTotalCents = typeof calculateBagGrandTotalCents === "function" && typeof readCartBusinesses === "function"
    ? calculateBagGrandTotalCents(readCartBusinesses()) : calculateCartSubtotalCents(CURRENT_CART_STATE);
  var barView = buildCartBarView(routeName, countCartItems(CURRENT_CART_STATE), bagTotalCents, readIsDesktopLayout());
  barElement.hidden = !barView.isVisible;
  document.body.classList.toggle("has-cart-bar", barView.isVisible);
  if (!barView.isVisible) { return; }
  barElement.querySelector(".cart-bar-label").textContent = barView.labelText;
  barElement.querySelector(".cart-bar-total").textContent = formatPriceCentsAsBRL(barView.totalCents);
}

/* Right after "Adicionar" the bar nudges once, so the eye finds it (no motion when the person asked for less). */
function popCartBar() {
  var barElement = document.getElementById("cart-bar");
  if (!barElement || barElement.hidden || readPrefersReducedMotion()) { return; }
  barElement.classList.remove("cart-bar-pop");
  void barElement.offsetWidth;
  barElement.classList.add("cart-bar-pop");
}

/* Computer layout: the brand and the search field live in the top bar (hidden on phones, see styles_desktop.css). */
function wireDesktopTopBar() {
  var brandElement = document.getElementById("nav-brand-link");
  if (brandElement) { brandElement.textContent = "Vitrine de " + DEMO_CITY.cityName; }
  document.querySelectorAll("[data-city-wordmark]").forEach(function (wordmarkElement) { wordmarkElement.textContent = "Vitrine de " + DEMO_CITY.cityName; });
  var searchFormElement = document.getElementById("nav-search-form");
  if (!searchFormElement) { return; }
  searchFormElement.addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    var trimmedQuery = document.getElementById("nav-search-input").value.trim();
    window.location.hash = trimmedQuery ? "#/buscar/" + encodeURIComponent(trimmedQuery) : "#/buscar";
  });
}

function markActiveNavigationTab(routeName) {
  document.querySelectorAll(".nav-tab").forEach(function (tabElement) {
    var isActiveTab = tabElement.getAttribute("data-route-name") === routeName;
    if (isActiveTab) { tabElement.setAttribute("aria-current", "page"); }
    if (!isActiveTab) { tabElement.removeAttribute("aria-current"); }
  });
  /* Computer top bar: "Para comerciantes" is the current page on the merchant screens. */
  var merchantLinkElement = document.querySelector(".nav-merchant-link");
  var currentRouteName = parseRouteFromHash(window.location.hash).routeName;
  if (currentRouteName === "planos" && arePlanScreensArchived()) { currentRouteName = ""; } /* archived: #/planos shows the home screen */
  if (merchantLinkElement && isMerchantRouteName(currentRouteName)) { merchantLinkElement.setAttribute("aria-current", "page"); }
  if (merchantLinkElement && !isMerchantRouteName(currentRouteName)) { merchantLinkElement.removeAttribute("aria-current"); }
  placeNavigationPill();
}

/* After a route change, move focus to the new screen's heading so screen readers announce it. */
function focusScreenHeading(screenRootElement) {
  var headingElement = screenRootElement.querySelector("h1");
  if (!headingElement) { return; }
  if (document.activeElement && document.activeElement !== document.body && screenRootElement.contains(document.activeElement)) { return; }
  headingElement.setAttribute("tabindex", "-1");
  headingElement.focus({ preventScroll: true });
}

/* The frame scrolls on a computer; on a phone the whole page does (see styles_base.css). */
function readAppScrollRoot() {
  var screenElement = document.querySelector(".phone-screen");
  if (screenElement && /auto|scroll/.test(getComputedStyle(screenElement).overflowY)) { return screenElement; }
  return null;
}

function scrollAppToTop() {
  var screenElement = document.querySelector(".phone-screen");
  if (screenElement) { screenElement.scrollTop = 0; }
  window.scrollTo(0, 0);
}

/* True when the current history entry is the one a sheet or modal pushed (so history.back() only removes that). */
function isHistoryEntryMarked(markerName) {
  return Boolean(window.history.state && window.history.state[markerName]);
}

/* Screens register timers, observers and document listeners here; they are stopped before the next screen draws. */
var ROUTE_CLEANUP_CALLBACKS = [];

function registerRouteCleanup(cleanupCallback) {
  if (typeof cleanupCallback === "function") { ROUTE_CLEANUP_CALLBACKS.push(cleanupCallback); }
}

function runRouteCleanups() {
  var pendingCallbacks = ROUTE_CLEANUP_CALLBACKS;
  ROUTE_CLEANUP_CALLBACKS = [];
  pendingCallbacks.forEach(function (cleanupCallback) {
    try { cleanupCallback(); } catch (cleanupError) { console.error(cleanupError); }
  });
}

/* If a screen throws, show a way back instead of a blank screen. */
function renderScreenErrorFallback(screenRootElement) {
  screenRootElement.innerHTML = '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">😕</div>' +
    '<h1 class="screen-title">Algo deu errado nesta tela</h1><p>Tente de novo ou volte ao início.</p></div>' +
    '<a class="primary-button empty-state-action" href="#/">Voltar ao início</a>';
}

function renderCurrentRoute(routeChangeEvent) {
  var screenRootElement = document.getElementById("screen-root");
  var parsedRoute = parseRouteFromHash(window.location.hash);
  var routeName = parsedRoute.routeName;
  var routeParam = parsedRoute.routeParam;
  var routeExtra = parsedRoute.routeExtra || "";
  hideToastMessage();
  runRouteCleanups();
  screenRootElement.setAttribute("data-route-name", routeName || "inicio"); /* the computer layout sizes each screen by it */
  try {
    renderRouteScreen(screenRootElement, routeName, routeParam, routeExtra);
  } catch (renderError) {
    console.error(renderError);
    renderScreenErrorFallback(screenRootElement);
    markActiveNavigationTab("");
  }

  if (typeof applyPageMetaForRoute === "function") { applyPageMetaForRoute(routeName, routeParam); }
  scrollAppToTop();
  placeCheckoutFooterAboveNavigation();
  updateCartBadgeCount();
  if (routeChangeEvent && routeChangeEvent.type === "hashchange") { focusScreenHeading(screenRootElement); }
}

function renderRouteScreen(screenRootElement, routeName, routeParam, routeExtra) {
  if (routeName === "") { renderHomeScreen(screenRootElement); markActiveNavigationTab("home"); }
  else if (routeName === "categoria") { renderCategoryScreen(screenRootElement, routeParam); markActiveNavigationTab("home"); }
  else if (routeName === "loja") { renderBusinessScreen(screenRootElement, routeParam, routeExtra); markActiveNavigationTab("home"); }
  else if (routeName === "buscar") { renderSearchScreen(screenRootElement, routeParam); markActiveNavigationTab("search"); }
  else if (routeName === "farmacias") { renderPharmacyDutyScreen(screenRootElement); markActiveNavigationTab("pharmacy"); }
  else if (routeName === "carrinho") { renderCartScreen(screenRootElement); markActiveNavigationTab("cart"); }
  else if (routeName === "seu-comercio") { renderMerchantPreviewScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "divulgar") { renderMerchantHandoutScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "planos" && !arePlanScreensArchived()) { renderPlansScreen(screenRootElement, routeParam); markActiveNavigationTab(""); }
  else if (routeName === "o-que-voce-paga") { renderWhatYouPayScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "painel") { renderMerchantPanelScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "aparencia") { renderStoreLookScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (OWNER_DASHBOARD_ROUTE_NAMES.indexOf(routeName) !== -1) { renderOwnerDashboardScreen(screenRootElement, routeParam); markActiveNavigationTab(""); }
  else if (routeName === "pedido-gerado") { renderOrderMessageScreen(screenRootElement, routeParam); markActiveNavigationTab("cart"); }
  else if (routeName === "enviar") { renderOrderSendScreen(screenRootElement); markActiveNavigationTab("cart"); }
  else if (routeName === "gestor") { renderCityManagerScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "sugerir") { renderSuggestStoreScreen(screenRootElement); markActiveNavigationTab(""); }
  else if (routeName === "meus-pedidos") { renderMyOrdersScreen(screenRootElement); markActiveNavigationTab("cart"); }
  else if (routeName === "pedido") { renderAppOrderTrackScreen(screenRootElement, routeParam); markActiveNavigationTab("cart"); }
  else { renderHomeScreen(screenRootElement); markActiveNavigationTab("home"); }
}

window.addEventListener("hashchange", function (hashChangeEvent) {
  var useScreenTransition = shouldUseScreenTransition({
    isDesktopLayout: typeof readIsDesktopLayout === "function" && readIsDesktopLayout(), prefersReducedMotion: readPrefersReducedMotion(),
    hasViewTransitionApi: typeof document.startViewTransition === "function", isHashChange: true
  });
  if (!useScreenTransition) { renderCurrentRoute(hashChangeEvent); return; }
  var screenTransition = document.startViewTransition(function () { renderCurrentRoute(hashChangeEvent); });
  /* A quick second click skips the first transition; that is expected, not an error. */
  [screenTransition.ready, screenTransition.finished, screenTransition.updateCallbackDone].forEach(function (transitionPromise) {
    if (transitionPromise && typeof transitionPromise.catch === "function") { transitionPromise.catch(function () {}); }
  });
});
document.addEventListener("click", function (clickEvent) {
  if (!clickEvent.target.closest || !clickEvent.target.closest("[data-demo-call]")) { return; }
  showToastMessage("Demonstração: o número é fictício. No app real, este botão liga para a farmácia.");
});
window.addEventListener("DOMContentLoaded", function () {
  document.documentElement.classList.toggle("plans-archived", arePlanScreensArchived());
  loadCartStateFromStorage();
  wireDesktopTopBar();
  renderCurrentRoute();
});
/* Offline copy (sw.js) only on the published https site; a local file:// copy never registers it. */
window.addEventListener("load", function () {
  if (!("serviceWorker" in navigator) || window.location.protocol !== "https:") { return; }
  navigator.serviceWorker.register("sw.js").catch(function (registerError) { console.warn(registerError); });
});
