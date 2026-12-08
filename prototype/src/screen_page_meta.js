"use strict";
/* Applies page_meta_logic.js after each screen draws: the tab title, the description and (only when turned on) the
   shop's schema.org card. Runs on the phone and the computer alike; the screen itself does not change. */

function findPageMetaContext(routeName, routeParam) {
  var context = { cityName: DEMO_CITY.cityName };
  if (routeName === "loja") { context.business = findDemoBusinessBySlug(routeParam); }
  if (routeName === "categoria") { context.category = findDemoCategoryBySlug(routeParam); }
  return context;
}

function applyStoreStructuredData(business) {
  var existingElement = document.getElementById("store-structured-data");
  if (existingElement) { existingElement.remove(); }
  if (!PAGE_META_PUBLISH_STRUCTURED_DATA || !business) { return; }
  var cardResult = buildStoreStructuredData(business, DEMO_CITY, window.location.href);
  if (cardResult.code !== "SUCCESS_STRUCTURED_DATA_BUILT") { return; }
  var scriptElement = document.createElement("script");
  scriptElement.type = "application/ld+json";
  scriptElement.id = "store-structured-data";
  scriptElement.textContent = JSON.stringify(cardResult.structuredData);
  document.head.appendChild(scriptElement);
}

function applyPageMetaForRoute(routeName, routeParam) {
  if (routeName === "planos" && arePlanScreensArchived()) { routeName = ""; } /* archived: #/planos shows the home screen */
  var context = findPageMetaContext(routeName, routeParam);
  var pageMeta = buildPageMeta(routeName, context);
  document.title = pageMeta.title;
  var descriptionElement = document.querySelector('meta[name="description"]');
  if (descriptionElement) { descriptionElement.setAttribute("content", pageMeta.description); }
  applyStoreStructuredData(routeName === "loja" ? context.business : null);
}
