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
  return DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES);
}

function findDemoBusinessBySlug(businessSlug) {
  return getAllDemoBusinesses().find(function (business) { return business.businessSlug === businessSlug; }) || null;
}

function findDemoCategoryBySlug(categorySlug) {
  return DEMO_CATEGORIES.find(function (category) { return category.categorySlug === categorySlug; }) || null;
}

/* Open/closed for display: hours, plus the on-duty pharmacy of the week. Orders still follow the hours only. */
function getBusinessOpenStatusNow(business) {
  var referenceDate = new Date();
  var openStatus = getBusinessOpenStatus(business.weeklyHours, referenceDate);
  if (!Array.isArray(business.pharmacyProducts)) { return openStatus; }
  return applyDutyToOpenStatus(openStatus, business.businessSlug, DEMO_PHARMACY_DUTY_ROTATION, referenceDate);
}

function buildOpenStatusChipHtml(business) {
  var openStatus = getBusinessOpenStatusNow(business);
  if (openStatus.isOnDuty) { return '<span class="status-chip chip-open">de plantão</span>'; }
  if (openStatus.isOpenNow) { return '<span class="status-chip chip-open">aberto</span>'; }
  var closedText = openStatus.nextOpeningLabel ? "fechado, " + openStatus.nextOpeningLabel : "fechado";
  return '<span class="status-chip chip-closed">' + escapeHtmlText(closedText) + "</span>";
}

function buildBusinessRowHtml(business) {
  var deliveryText = business.deliveryAvailable ? "entrega " + (business.deliveryFeeCents > 0 ? formatPriceCentsAsBRL(business.deliveryFeeCents) : "grátis") : "só retirada";
  var coverStyle = "background: linear-gradient(135deg, " + business.coverGradient[0] + ", " + business.coverGradient[1] + ");";
  return '<a class="business-row" href="#/loja/' + escapeHtmlText(business.businessSlug) + '">' +
    '<span class="business-row-emoji" aria-hidden="true" style="' + coverStyle + '">' + business.coverEmoji + "</span>" +
    "<span><span class=\"business-row-name\">" + escapeHtmlText(business.businessName) + "</span>" +
    '<span class="business-row-meta">' + escapeHtmlText(business.shortDescription) + "</span>" +
    '<span class="business-row-meta">' + buildOpenStatusChipHtml(business) + " " + escapeHtmlText(deliveryText) + "</span></span></a>";
}

function showToastMessage(messageText) {
  var toastElement = document.getElementById("toast-message");
  toastElement.textContent = messageText;
  toastElement.classList.add("toast-visible");
  window.clearTimeout(showToastMessage.hideTimerId);
  showToastMessage.hideTimerId = window.setTimeout(function () { toastElement.classList.remove("toast-visible"); }, 2600);
}

function updateCartBadgeCount() {
  var badgeElement = document.getElementById("nav-cart-badge");
  var itemsCount = countCartItems(CURRENT_CART_STATE);
  badgeElement.textContent = String(itemsCount);
  badgeElement.classList.toggle("badge-visible", itemsCount > 0);
  var badgeSpokenElement = document.getElementById("nav-cart-count-text");
  if (badgeSpokenElement) { badgeSpokenElement.textContent = itemsCount > 0 ? ", " + itemsCount + (itemsCount === 1 ? " item" : " itens") : ""; }
}

function markActiveNavigationTab(routeName) {
  document.querySelectorAll(".nav-tab").forEach(function (tabElement) {
    var isActiveTab = tabElement.getAttribute("data-route-name") === routeName;
    if (isActiveTab) { tabElement.setAttribute("aria-current", "page"); }
    if (!isActiveTab) { tabElement.removeAttribute("aria-current"); }
  });
}

/* After a route change, move focus to the new screen's heading so screen readers announce it. */
function focusScreenHeading(screenRootElement) {
  var headingElement = screenRootElement.querySelector("h1");
  if (!headingElement) { return; }
  if (document.activeElement && document.activeElement !== document.body && screenRootElement.contains(document.activeElement)) { return; }
  headingElement.setAttribute("tabindex", "-1");
  headingElement.focus({ preventScroll: true });
}

function renderCurrentRoute(routeChangeEvent) {
  var screenRootElement = document.getElementById("screen-root");
  var parsedRoute = parseRouteFromHash(window.location.hash);
  var routeName = parsedRoute.routeName;
  var routeParam = parsedRoute.routeParam;

  if (routeName === "") { renderHomeScreen(screenRootElement); markActiveNavigationTab("home"); }
  else if (routeName === "categoria") { renderCategoryScreen(screenRootElement, routeParam); markActiveNavigationTab("home"); }
  else if (routeName === "loja") { renderBusinessScreen(screenRootElement, routeParam); markActiveNavigationTab("home"); }
  else if (routeName === "buscar") { renderSearchScreen(screenRootElement); markActiveNavigationTab("search"); }
  else if (routeName === "farmacias") { renderPharmacyDutyScreen(screenRootElement); markActiveNavigationTab("pharmacy"); }
  else if (routeName === "carrinho") { renderCartScreen(screenRootElement); markActiveNavigationTab("cart"); }
  else if (routeName === "seu-comercio") { renderMerchantPreviewScreen(screenRootElement); markActiveNavigationTab("home"); }
  else if (routeName === "divulgar") { renderMerchantHandoutScreen(screenRootElement); markActiveNavigationTab("home"); }
  else if (routeName === "painel") { renderMerchantPanelScreen(screenRootElement); markActiveNavigationTab("home"); }
  else if (routeName === "pedido-gerado") { renderOrderMessageScreen(screenRootElement); markActiveNavigationTab("cart"); }
  else { renderHomeScreen(screenRootElement); markActiveNavigationTab("home"); }

  document.querySelector(".phone-screen").scrollTop = 0;
  updateCartBadgeCount();
  if (routeChangeEvent && routeChangeEvent.type === "hashchange") { focusScreenHeading(screenRootElement); }
}

window.addEventListener("hashchange", renderCurrentRoute);
document.addEventListener("click", function (clickEvent) {
  if (!clickEvent.target.closest || !clickEvent.target.closest("[data-demo-call]")) { return; }
  showToastMessage("Demonstração: o número é fictício. No app real, este botão liga para a farmácia.");
});
window.addEventListener("DOMContentLoaded", function () {
  loadCartStateFromStorage();
  renderCurrentRoute();
});
