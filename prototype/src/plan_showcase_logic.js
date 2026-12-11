"use strict";
/* Plan showcases: which demo store shows which plan, the free plan's upsell note, the store link for the QR,
   the story image layout and the video chapters. Pure, no DOM. */

var merchantPlanApi = (typeof module !== "undefined" && module.exports) ? require("./merchant_plan_logic.js") : {
  MERCHANT_PLAN_ORDER: MERCHANT_PLAN_ORDER, MERCHANT_PLAN_LABELS: MERCHANT_PLAN_LABELS,
  listMerchantPlanFeatures: listMerchantPlanFeatures, resolveMerchantPlan: resolveMerchantPlan, isMerchantFeatureEnabled: isMerchantFeatureEnabled,
  isPharmacyBusiness: isPharmacyBusiness
};

/* Demo stores for each plan, shown on the "Planos" screen. All fictional. */
var PLAN_DEMO_STORES = {
  free: [{ businessSlug: "sorveteria-geladinho-demo", demoEffect: "Cardápio com animação leve" }],
  plus: [
    { businessSlug: "doces-da-dona-cida-demo", demoEffect: "Prateleira de destaques e QR da loja" },
    { businessSlug: "farmacia-central-demo", demoEffect: "QR da loja, sem destaque nem promoção (regra da farmácia)" }
  ],
  pro: [
    { businessSlug: "sushi-hana-demo", demoEffect: "Prateleira de destaques, vídeo curto e imagem para story" },
    { businessSlug: "lanchonete-do-trevo-demo", demoEffect: "Prateleira de destaques e imagem para story" }
  ]
};

var MERCHANT_FEATURE_LABELS = {
  menu_basic_motion: "Cardápio com animações leves", sales_summary: "Painel com os pedidos de hoje e da semana", store_qr_code: "QR e folheto da própria loja",
  custom_accent_theme: "Capa completa com a arte da loja", product_photos: "Foto em cada produto", featured_highlights: "Destaques do dia",
  weekly_stats: "Painel completo: pedidos do mês, cliques por produto e histórico", featured_product_showcase: "Vitrine animada do produto destaque",
  rich_motion: "Animações caprichadas", product_video: "Vídeo curto do produto", story_image_generator: "Imagem pronta para story",
  sales_reports: "Relatórios: horário de pico, comparação com o mês anterior e planilha"
};

/* What each plan adds over the previous one, with labels, for the comparison screen. */
function buildPlanComparison(productLimits) {
  return merchantPlanApi.MERCHANT_PLAN_ORDER.map(function (planName, planIndex) {
    var previousFeatures = planIndex === 0 ? [] : merchantPlanApi.listMerchantPlanFeatures(merchantPlanApi.MERCHANT_PLAN_ORDER[planIndex - 1]);
    var addedFeatures = merchantPlanApi.listMerchantPlanFeatures(planName).filter(function (featureName) { return previousFeatures.indexOf(featureName) === -1; });
    var productLimit = productLimits ? productLimits[planName] : undefined;
    return {
      planName: planName, planLabel: merchantPlanApi.MERCHANT_PLAN_LABELS[planName],
      addedFeatureLabels: addedFeatures.map(function (featureName) { return MERCHANT_FEATURE_LABELS[featureName] || featureName; }),
      productLimitText: productLimit === null ? "Produtos sem limite" : (Number.isInteger(productLimit) ? "Até " + productLimit + " produtos" : ""),
      demoStores: PLAN_DEMO_STORES[planName] || []
    };
  });
}

/* Little band on a demo store saying which plan it shows; the free one also says what Plus would add. */
function buildPlanDemoNote(business) {
  var planName = merchantPlanApi.resolveMerchantPlan(business).planName;
  var planLabel = merchantPlanApi.MERCHANT_PLAN_LABELS[planName];
  var nextPlan = merchantPlanApi.MERCHANT_PLAN_ORDER[merchantPlanApi.MERCHANT_PLAN_ORDER.indexOf(planName) + 1] || null;
  var upsellLabels = [];
  /* Dona Lurdes 10/12: a pharmacy is a directory page with no products, so nothing above its plan is offered there. */
  if (nextPlan && !merchantPlanApi.isPharmacyBusiness(business)) {
    var currentFeatures = merchantPlanApi.listMerchantPlanFeatures(planName);
    upsellLabels = merchantPlanApi.listMerchantPlanFeatures(nextPlan).filter(function (featureName) {
      if (currentFeatures.indexOf(featureName) !== -1) { return false; }
      return merchantPlanApi.isMerchantFeatureEnabled(Object.assign({}, business, { merchantPlan: nextPlan }), featureName);
    }).map(function (featureName) { return MERCHANT_FEATURE_LABELS[featureName] || featureName; });
  }
  /* A profile nobody claimed has no owner who picked a plan, so it shows no plan band ("Não reivindicado" + "plano Grátis" contradicted). */
  var isUnclaimed = Boolean(business) && business.verificationStatus === "not_claimed";
  return { planName: planName, planLabel: planLabel, nextPlanLabel: nextPlan ? merchantPlanApi.MERCHANT_PLAN_LABELS[nextPlan] : null, upsellLabels: upsellLabels,
    showBand: !isUnclaimed, plansLinkHash: "#/planos/" + planName };
}

/* Products the store marked for its showcase (the shelf and the story image). Sold-out ones are left out. */
function listShowcaseProducts(business) {
  var showcaseProducts = [];
  ((business && business.menuSections) || []).forEach(function (menuSection) {
    (menuSection.products || []).forEach(function (menuProduct) {
      if (menuProduct.inShowcase === true && menuProduct.soldOut !== true) { showcaseProducts.push(menuProduct); }
    });
  });
  return showcaseProducts;
}

/* Public link to one store, for its QR code and story image. Slug is checked so the URL cannot be bent. */
function buildStoreLinkUrl(publicAppUrl, businessSlug) {
  if (typeof businessSlug !== "string" || !/^[a-z0-9-]+$/.test(businessSlug)) { return { code: "ERROR_INVALID_SLUG" }; }
  var baseUrl = String(publicAppUrl || "").replace(/#.*$/, "");
  if (!/^https:\/\//.test(baseUrl)) { return { code: "ERROR_INVALID_BASE_URL" }; }
  return { code: "SUCCESS_LINK_BUILT", linkUrl: baseUrl + "#/loja/" + businessSlug };
}

/* Link to one product of a shop: opens the shop and the product sheet (spec v1.1, 11.1). */
function buildProductLinkUrl(publicAppUrl, businessSlug, productSlug) {
  var storeLink = buildStoreLinkUrl(publicAppUrl, businessSlug);
  if (storeLink.code !== "SUCCESS_LINK_BUILT") { return storeLink; }
  if (typeof productSlug !== "string" || !/^[a-z0-9-]+$/.test(productSlug)) { return { code: "ERROR_INVALID_SLUG" }; }
  return { code: "SUCCESS_LINK_BUILT", linkUrl: storeLink.linkUrl + "/" + productSlug };
}

function buildCategoryLinkUrl(publicAppUrl, categorySlug) {
  if (typeof categorySlug !== "string" || !/^[a-z0-9-]+$/.test(categorySlug)) { return { code: "ERROR_INVALID_SLUG" }; }
  var baseUrl = String(publicAppUrl || "").replace(/#.*$/, "");
  if (!/^https:\/\//.test(baseUrl)) { return { code: "ERROR_INVALID_BASE_URL" }; }
  return { code: "SUCCESS_LINK_BUILT", linkUrl: baseUrl + "#/categoria/" + categorySlug };
}

/* Wraps text into lines of at most maxChars, breaking at spaces (a single long word stays whole). */
function wrapTextIntoLines(text, maxChars) {
  var lines = [];
  String(text || "").split(/\s+/).filter(Boolean).forEach(function (word) {
    var lastLine = lines[lines.length - 1];
    if (lastLine !== undefined && (lastLine + " " + word).length <= maxChars) { lines[lines.length - 1] = lastLine + " " + word; return; }
    lines.push(word);
  });
  return lines;
}

/* Story image (1080 × 1920): the store's paint, awning stripes, the product big, name, price and where to order. */
function buildStoryImageLayout(storyDetails) {
  var details = storyDetails || {};
  if (!details.productName || !Number.isInteger(details.priceCents)) { return { code: "ERROR_MISSING_PRODUCT" }; }
  var nameLines = wrapTextIntoLines(details.productName, 18).slice(0, 3);
  var nameTopY = 1240;
  var lineHeight = 100;
  return {
    code: "SUCCESS_LAYOUT_BUILT", width: 1080, height: 1920,
    paintColor: details.paintColor || "#17603A", stripeColor: "#FFFFFF",
    storeName: String(details.storeName || ""), productEmoji: details.productEmoji || "🍽️",
    nameLines: nameLines.map(function (lineText, lineIndex) { return { lineText: lineText, lineY: nameTopY + lineIndex * lineHeight }; }),
    priceY: nameTopY + nameLines.length * lineHeight + 60, footerY: 1700,
    footerText: "Peça pelo WhatsApp: link na bio", footerUrlText: String(details.storeUrlText || "")
  };
}

/* Video chapters as timeline segments in percent; chapters must start at 0 and go up. */
function buildVideoChapterSegments(videoChapters, durationSeconds) {
  if (!Array.isArray(videoChapters) || videoChapters.length === 0 || !(durationSeconds > 0)) { return []; }
  return videoChapters.map(function (videoChapter, chapterIndex) {
    var nextStart = chapterIndex + 1 < videoChapters.length ? videoChapters[chapterIndex + 1].startSeconds : durationSeconds;
    var startSeconds = Math.max(0, Math.min(durationSeconds, videoChapter.startSeconds));
    var endSeconds = Math.max(startSeconds, Math.min(durationSeconds, nextStart));
    return { chapterTitle: videoChapter.chapterTitle, startSeconds: startSeconds, endSeconds: endSeconds,
      widthPercent: ((endSeconds - startSeconds) / durationSeconds) * 100 };
  });
}

function findVideoChapterIndex(chapterSegments, currentSeconds) {
  for (var segmentIndex = chapterSegments.length - 1; segmentIndex >= 0; segmentIndex--) {
    if (currentSeconds >= chapterSegments[segmentIndex].startSeconds) { return segmentIndex; }
  }
  return 0;
}

function formatVideoClock(totalSeconds) {
  var safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return Math.floor(safeSeconds / 60) + ":" + String(safeSeconds % 60).padStart(2, "0");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PLAN_DEMO_STORES: PLAN_DEMO_STORES, MERCHANT_FEATURE_LABELS: MERCHANT_FEATURE_LABELS,
    buildPlanComparison: buildPlanComparison, buildPlanDemoNote: buildPlanDemoNote, listShowcaseProducts: listShowcaseProducts,
    buildStoreLinkUrl: buildStoreLinkUrl, buildProductLinkUrl: buildProductLinkUrl, buildCategoryLinkUrl: buildCategoryLinkUrl, wrapTextIntoLines: wrapTextIntoLines, buildStoryImageLayout: buildStoryImageLayout,
    buildVideoChapterSegments: buildVideoChapterSegments,
    findVideoChapterIndex: findVideoChapterIndex, formatVideoClock: formatVideoClock
  };
}
