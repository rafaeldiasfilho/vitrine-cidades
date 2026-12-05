"use strict";
/* Product ad (2026-12-05): each shop dresses its product pictures its own way; photos only on Plus and Pro. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
globalThis.isMerchantFeatureEnabled = require("../src/merchant_plan_logic.js").isMerchantFeatureEnabled;
const { resolveProductAd, resolveSectionAdFrame, setProductAdStyleInBusiness, sanitizeProductAdStyle, listShownPhotoCredits } = require("../src/product_ad_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");

const prototypeFolder = path.join(__dirname, "..");
const findBusiness = (slug) => DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === slug);
const findProduct = (business, slug) => business.menuSections.flatMap((section) => section.products).find((product) => product.productSlug === slug);

function buildBusiness(overrides) {
  return Object.assign({
    businessSlug: "loja-teste", merchantPlan: "plus",
    productAdStyle: { backdrop: "dark", tone: "carvao", frame: "wide" },
    menuSections: [
      { sectionName: "Lanches", products: [
        { productSlug: "a", productEmoji: "🍔", productPhoto: { src: "assets/products/a.jpg", credit: "Autora A (CC BY 2.0)" } },
        { productSlug: "b", productEmoji: "🌭", adStyle: { backdrop: "light", badge: "novo" } }
      ] },
      { sectionName: "Bebidas", adStyle: { frame: "square", tone: "ceu" }, products: [{ productSlug: "c", productEmoji: "🥤" }] }
    ]
  }, overrides);
}

test("the most specific choice wins: product over section over shop", () => {
  const business = buildBusiness();
  const productA = resolveProductAd(business, business.menuSections[0].products[0]);
  assert.equal(productA.backdrop, "dark");
  assert.equal(productA.frame, "wide");
  const productB = resolveProductAd(business, business.menuSections[0].products[1]);
  assert.equal(productB.backdrop, "light");
  assert.equal(productB.badgeLabel, "Novo");
  assert.equal(productB.tone, "carvao", "unset fields keep the shop's");
  const productC = resolveProductAd(business, business.menuSections[1].products[0]);
  assert.equal(productC.tone, "ceu");
  assert.equal(productC.toneHex, "#6CC3F0");
  assert.equal(resolveSectionAdFrame(business, business.menuSections[1]), "square");
});

test("a photo shows on Plus and Pro, the emoji on Grátis", () => {
  const plusView = resolveProductAd(buildBusiness(), buildBusiness().menuSections[0].products[0]);
  assert.equal(plusView.photoSrc, "assets/products/a.jpg");
  assert.equal(plusView.photoCredit, "Autora A (CC BY 2.0)");
  const freeBusiness = buildBusiness({ merchantPlan: "free" });
  const freeView = resolveProductAd(freeBusiness, freeBusiness.menuSections[0].products[0]);
  assert.equal(freeView.photoSrc, "");
  assert.equal(freeView.productEmoji, "🍔");
  assert.deepEqual(listShownPhotoCredits(freeBusiness), []);
  assert.deepEqual(listShownPhotoCredits(buildBusiness()), ["Autora A (CC BY 2.0)"]);
});

test("'Minha foto inteira' with no photo to show falls back to the shop colour", () => {
  const business = buildBusiness({ productAdStyle: { backdrop: "photo" } });
  assert.equal(resolveProductAd(business, business.menuSections[0].products[0]).backdrop, "photo");
  assert.equal(resolveProductAd(business, business.menuSections[0].products[0]).photoFit, "cover");
  assert.equal(resolveProductAd(business, business.menuSections[1].products[0]).backdrop, "store");
});

test("bad values are dropped and texts are trimmed to their limit", () => {
  assert.deepEqual(sanitizeProductAdStyle({ backdrop: "neon", tone: "#123456", frame: "circle", badge: "x", caption: "  Feito   na chapa  " }, "store"), { caption: "Feito na chapa" });
  assert.equal(sanitizeProductAdStyle({ caption: "x".repeat(60) }, "store").caption.length, 28);
  assert.deepEqual(sanitizeProductAdStyle({ frame: "tall" }, "product"), {}, "a product cannot change the list layout");
  assert.deepEqual(sanitizeProductAdStyle(null, "store"), {});
  const business = buildBusiness({ productAdStyle: { badge: "custom", badgeText: "  Só sábado  " } });
  assert.equal(resolveProductAd(business, business.menuSections[1].products[0]).badgeLabel, "Só sábado");
  assert.equal(resolveProductAd(business, null).code, "ERROR_MISSING_PRODUCT");
});

test("saving for the whole shop clears the same fields set lower down, keeps the rest", () => {
  const business = buildBusiness();
  const saveResult = setProductAdStyleInBusiness(business, "store", "a", { backdrop: "wood", tone: "rosa" });
  assert.equal(saveResult.code, "SUCCESS_AD_SAVED");
  const saved = saveResult.business;
  assert.equal(saved.productAdStyle.backdrop, "wood");
  assert.equal(saved.productAdStyle.frame, "wide", "untouched shop fields stay");
  assert.deepEqual(saved.menuSections[0].products[1].adStyle, { badge: "novo" }, "product keeps its seal, loses its backdrop");
  assert.deepEqual(saved.menuSections[1].adStyle, { frame: "square" }, "section keeps its frame, loses its tone");
  assert.equal(business.productAdStyle.backdrop, "dark", "the original is not changed");
  assert.deepEqual(business.menuSections[0].products[1].adStyle, { backdrop: "light", badge: "novo" });
});

test("saving for a section or one product reaches only them", () => {
  const business = buildBusiness();
  const sectionSave = setProductAdStyleInBusiness(business, "section", "a", { frame: "tall", caption: "Na chapa" }).business;
  assert.deepEqual(sectionSave.menuSections[0].adStyle, { frame: "tall", caption: "Na chapa" });
  assert.equal(sectionSave.menuSections[1], business.menuSections[1], "other section untouched");
  const productSave = setProductAdStyleInBusiness(business, "product", "c", { badge: "promocao", frame: "tall" }).business;
  assert.deepEqual(findProduct(productSave, "c").adStyle, { badge: "promocao" });
  assert.equal(findProduct(productSave, "a"), findProduct(business, "a"));
});

test("saving refuses unknown scope, product or an empty change", () => {
  const business = buildBusiness();
  assert.equal(setProductAdStyleInBusiness(business, "city", "a", { backdrop: "wood" }).code, "ERROR_UNKNOWN_SCOPE");
  assert.equal(setProductAdStyleInBusiness(business, "product", "zzz", { backdrop: "wood" }).code, "ERROR_PRODUCT_NOT_FOUND");
  assert.equal(setProductAdStyleInBusiness(business, "store", "a", { backdrop: "neon" }).code, "ERROR_NOTHING_TO_SAVE");
  assert.equal(setProductAdStyleInBusiness(null, "store", "a", { backdrop: "wood" }).code, "ERROR_MISSING_BUSINESS");
});

test("demo shops look different from each other and every photo file exists with a credit", () => {
  const styles = ["lanchonete-do-trevo-demo", "doces-da-dona-cida-demo", "sorveteria-geladinho-demo"].map((slug) => {
    const business = findBusiness(slug);
    const view = resolveProductAd(business, business.menuSections[0].products[0]);
    return view.backdrop + "/" + view.frame;
  });
  assert.equal(new Set(styles).size, 3, styles.join(" "));
  DEMO_FOOD_BUSINESSES.forEach((business) => business.menuSections.forEach((section) => section.products.forEach((product) => {
    if (!product.productPhoto) { return; }
    assert.ok(fs.existsSync(path.join(prototypeFolder, product.productPhoto.src)), product.productPhoto.src);
    assert.match(product.productPhoto.credit, /\((CC BY|domínio público)/, product.productSlug);
  })));
  assert.equal(resolveProductAd(findBusiness("lanchonete-do-trevo-demo"), findProduct(findBusiness("lanchonete-do-trevo-demo"), "x-salada")).badgeLabel, "Mais pedido");
});

test("menu, spotlight, shelf, orbit, search and the owner panel all draw the product ad", () => {
  const read = (relativePath) => fs.readFileSync(path.join(prototypeFolder, relativePath), "utf8");
  assert.match(read("src/screen_business_page.js"), /buildProductAdPictureHtml\(resolveProductAd\(business, menuProduct\), "thumb"\)/);
  assert.match(read("src/screen_business_page.js"), /ad-frame-' \+ resolveSectionAdFrame\(business, menuSection\)/);
  assert.match(read("src/screen_business_page.js"), /buildPhotoCreditsHtml\(business\)/, "photos carry their authors' credit");
  assert.match(read("src/screen_product_spotlight.js"), /buildSpotlightPictureHtml\(business, menuProduct\)/);
  assert.match(read("src/screen_plan_showcases.js"), /buildShelfPictureHtml\(business, menuProduct\)/);
  assert.match(read("src/screen_plan_showcases.js"), /buildOrbitFoodHtml\(business, menuProduct\)/);
  assert.match(read("src/screen_category_and_search.js"), /resolveProductAd\(findDemoBusinessBySlug\(foodMatch\.businessSlug\)/);
  assert.match(read("src/screen_merchant_panel.js"), /buildProductAdEditorHtml\(business\)/);
  assert.match(read("src/screen_merchant_panel.js"), /wireProductAdEditor\(screenRootElement,/);
  const indexHtml = read("index.html");
  const order = ["src/merchant_plan_logic.js", "src/product_ad_logic.js", "src/screen_product_ad.js", "src/screen_product_spotlight.js", "src/screen_product_ad_editor.js", "src/screen_merchant_panel.js"];
  order.forEach((scriptPath) => assert.ok(indexHtml.includes(scriptPath), scriptPath));
  order.slice(1).forEach((scriptPath, index) => assert.ok(indexHtml.indexOf(order[index]) < indexHtml.indexOf(scriptPath), order[index] + " before " + scriptPath));
  assert.ok(indexHtml.includes("styles/styles_product_ad.css"));
});
