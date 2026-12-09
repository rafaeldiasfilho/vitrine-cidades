"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PLAN_DEMO_STORES, buildPlanComparison, buildPlanDemoNote, listShowcaseProducts, buildStoreLinkUrl, wrapTextIntoLines,
  buildStoryImageLayout, stepShowcaseIndex, buildVideoChapterSegments, findVideoChapterIndex, formatVideoClock
} = require("../src/plan_showcase_logic.js");

test("plan comparison: each plan adds something, limits read in Portuguese", () => {
  const planRows = buildPlanComparison({ free: 30, plus: 150, pro: null });
  assert.deepEqual(planRows.map((planRow) => planRow.planLabel), ["Grátis", "Plus", "Pro"]);
  planRows.forEach((planRow) => assert.ok(planRow.addedFeatureLabels.length > 0, planRow.planName));
  assert.equal(planRows[0].productLimitText, "Até 30 produtos");
  assert.equal(planRows[2].productLimitText, "Produtos sem limite");
  assert.ok(planRows[2].addedFeatureLabels.includes("Vídeo curto do produto"));
  assert.ok(!planRows[1].addedFeatureLabels.includes("Vídeo curto do produto"), "video is Pro only");
  assert.equal(buildPlanComparison()[0].productLimitText, "", "no limits given, no text");
});

test("free store note tells what Plus adds; Pro has nothing above it", () => {
  const freeNote = buildPlanDemoNote({ merchantPlan: "free", menuSections: [] });
  assert.equal(freeNote.planLabel, "Grátis");
  assert.equal(freeNote.nextPlanLabel, "Plus");
  /* 09/12, Especificação Mestra v1.1 (10.5): the basic QR is free for every shop, so Plus no longer sells it. */
  assert.ok(!freeNote.upsellLabels.includes("QR e folheto da própria loja"));
  assert.ok(freeNote.upsellLabels.length > 0);
  const proNote = buildPlanDemoNote({ merchantPlan: "pro", menuSections: [] });
  assert.equal(proNote.nextPlanLabel, null);
  assert.deepEqual(proNote.upsellLabels, []);
});

test("pharmacy note never sells showcase, video or story (RDC 44/2009)", () => {
  const pharmacyNote = buildPlanDemoNote({ merchantPlan: "plus", pharmacyProducts: [] });
  const joined = pharmacyNote.upsellLabels.join(" | ");
  assert.doesNotMatch(joined, /Vitrine animada|Vídeo|story|Destaques/);
});

test("showcase products skip sold-out and unmarked items", () => {
  const products = listShowcaseProducts({ menuSections: [{ products: [
    { productSlug: "a", inShowcase: true }, { productSlug: "b", inShowcase: true, soldOut: true }, { productSlug: "c" }
  ] }] });
  assert.deepEqual(products.map((menuProduct) => menuProduct.productSlug), ["a"]);
});

test("store link: only https base and plain slugs", () => {
  assert.deepEqual(buildStoreLinkUrl("https://x.github.io/app/", "sushi-hana-demo"), { code: "SUCCESS_LINK_BUILT", linkUrl: "https://x.github.io/app/#/loja/sushi-hana-demo" });
  assert.equal(buildStoreLinkUrl("https://x.github.io/app/#/old", "a").linkUrl, "https://x.github.io/app/#/loja/a");
  assert.equal(buildStoreLinkUrl("javascript:alert(1)//", "a").code, "ERROR_INVALID_BASE_URL");
  assert.equal(buildStoreLinkUrl("https://x.io/", "../../evil").code, "ERROR_INVALID_SLUG");
  assert.equal(buildStoreLinkUrl("https://x.io/", "a\"onload").code, "ERROR_INVALID_SLUG");
});

test("text wraps at spaces and keeps long words whole", () => {
  assert.deepEqual(wrapTextIntoLines("Combinado Hana (20 peças)", 16), ["Combinado Hana", "(20 peças)"]);
  assert.deepEqual(wrapTextIntoLines("Supercalifragilístico", 5), ["Supercalifragilístico"]);
  assert.deepEqual(wrapTextIntoLines("", 10), []);
});

test("story layout: price tag never runs into the footer, even with long names", () => {
  ["X-salada", "Combinado Hana (20 peças)", "Bolo de cenoura com chocolate e cobertura extra de brigadeiro"].forEach((productName) => {
    const storyLayout = buildStoryImageLayout({ productName: productName, priceCents: 1800, storeName: "Loja" });
    assert.equal(storyLayout.code, "SUCCESS_LAYOUT_BUILT");
    assert.ok(storyLayout.nameLines.length <= 3);
    assert.ok(storyLayout.nameLines[0].lineY - 46 > 820 + 330, "name below the product circle");
    assert.ok(storyLayout.priceY + 62 < storyLayout.footerY - 30, "price above footer for " + productName);
  });
  assert.equal(buildStoryImageLayout({ productName: "X" }).code, "ERROR_MISSING_PRODUCT");
  assert.equal(buildStoryImageLayout(null).code, "ERROR_MISSING_PRODUCT");
});

test("orbit stepper wraps both ways and says where the plate leaves", () => {
  assert.deepEqual(stepShowcaseIndex(3, 1, 4), { code: "SUCCESS_STEPPED", nextIndex: 0, exitSide: "left" });
  assert.deepEqual(stepShowcaseIndex(0, -1, 4), { code: "SUCCESS_STEPPED", nextIndex: 3, exitSide: "right" });
  assert.equal(stepShowcaseIndex(0, 1, 0).code, "ERROR_EMPTY_SHOWCASE");
});

test("video chapters become timeline segments that add up to the whole video", () => {
  const chapterSegments = buildVideoChapterSegments([{ startSeconds: 0, chapterTitle: "A" }, { startSeconds: 3, chapterTitle: "B" }, { startSeconds: 5.5, chapterTitle: "C" }], 8);
  assert.equal(chapterSegments.length, 3);
  assert.ok(Math.abs(chapterSegments.reduce((total, segment) => total + segment.widthPercent, 0) - 100) < 1e-9);
  assert.equal(findVideoChapterIndex(chapterSegments, 0), 0);
  assert.equal(findVideoChapterIndex(chapterSegments, 3.2), 1);
  assert.equal(findVideoChapterIndex(chapterSegments, 7.9), 2);
  assert.deepEqual(buildVideoChapterSegments([], 8), []);
  assert.deepEqual(buildVideoChapterSegments([{ startSeconds: 0 }], NaN), [], "duration unknown before metadata loads");
  const clamped = buildVideoChapterSegments([{ startSeconds: 0 }, { startSeconds: 20 }], 8);
  assert.equal(clamped[1].widthPercent, 0, "a chapter past the end is empty, not negative");
});

test("video clock reads m:ss", () => {
  assert.equal(formatVideoClock(0), "0:00");
  assert.equal(formatVideoClock(8.4), "0:08");
  assert.equal(formatVideoClock(75), "1:15");
  assert.equal(formatVideoClock(NaN), "0:00");
});

test("every plan has at least one demo store listed", () => {
  ["free", "plus", "pro"].forEach((planName) => assert.ok(PLAN_DEMO_STORES[planName].length > 0, planName));
});
