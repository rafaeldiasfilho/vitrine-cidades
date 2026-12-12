"use strict";
/* Research of 07/12: price seal, trust facts, "fechado hoje", owner tags, "Sobrou hoje", moments of the day. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
Object.assign(global, require("../src/business_hours_logic.js"));
const trust = require("../src/store_trust_logic.js");
const daily = require("../src/owner_daily_logic.js");
const moments = require("../src/city_moments_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");
const { DEMO_CITY_PICKS } = require("../data/demo_city_data.js");

/* 2026-12-07 is a Monday (getDay() === 1). */
const MONDAY_NOON = new Date(2026, 11, 7, 12, 0);
const MONDAY_EVENING = new Date(2026, 11, 7, 19, 0);
const TUESDAY_NOON = new Date(2026, 11, 8, 12, 0);
const TREVO = DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === "lanchonete-do-trevo-demo");
const DONA_CIDA = DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === "doces-da-dona-cida-demo");
const GELADINHO = DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === "sorveteria-geladinho-demo");

test("joinPortugueseList and formatClockAsShortLabel", () => {
  assert.equal(trust.joinPortugueseList(["Centro"]), "Centro");
  assert.equal(trust.joinPortugueseList(["Centro", "Vila Nova", "Bela Vista"]), "Centro, Vila Nova e Bela Vista");
  assert.equal(trust.formatClockAsShortLabel("15:00"), "15h");
  assert.equal(trust.formatClockAsShortLabel("14:30"), "14h30");
  assert.equal(trust.formatClockAsShortLabel("25:00"), "");
});

test("buildStoreTrustFacts: since, owner, area (capped), reviews; never a star rating", () => {
  const factsResult = trust.buildStoreTrustFacts(TREVO, MONDAY_NOON);
  assert.equal(factsResult.code, "SUCCESS_FACTS_BUILT");
  const labels = factsResult.facts.map((fact) => fact.factLabel);
  assert.ok(labels.includes("Na cidade desde 2009"));
  assert.ok(labels.includes("Quem faz: Seu Valdir"));
  assert.ok(labels.some((label) => label === "Entrega em Centro, Vila Nova, Jardim Primavera, Bela Vista e mais 1"));
  assert.ok(!labels.join(" ").match(/★|\d,\d estrelas|nota \d/));
});

test("buildStoreTrustFacts: a pickup-only shop shows no delivery area", () => {
  const pickupOnly = Object.assign({}, TREVO, { deliveryAvailable: false });
  assert.ok(!trust.buildStoreTrustFacts(pickupOnly, MONDAY_NOON).facts.some((fact) => fact.factKind === "area"));
});

test("buildStoreTrustFacts: the owner's name needs the owner's consent (LGPD)", () => {
  const noConsent = Object.assign({}, TREVO, { storeFacts: Object.assign({}, TREVO.storeFacts, { ownerConsented: false }) });
  const labels = trust.buildStoreTrustFacts(noConsent, MONDAY_NOON).facts.map((fact) => fact.factLabel);
  assert.ok(!labels.some((label) => label.startsWith("Quem faz")));
});

test("buildStoreTrustFacts: a future 'since' year and a shop without facts are left out", () => {
  const futureShop = { storeFacts: { sinceYear: 2099 } };
  assert.equal(trust.buildStoreTrustFacts(futureShop, MONDAY_NOON).code, "ERROR_NO_STORE_FACTS");
  assert.equal(trust.buildStoreTrustFacts({}, MONDAY_NOON).code, "ERROR_NO_STORE_FACTS");
});

test("buildStorePricePromise: 'sem taxa do app' always, 'mesmo preço do balcão' only when the store promised", () => {
  assert.deepEqual(trust.buildStorePricePromise(TREVO).promiseItems, ["Mesmo preço do balcão", "Sem taxa do app"]);
  assert.deepEqual(trust.buildStorePricePromise({ businessName: "X" }).promiseItems, ["Sem taxa do app"]);
});

test("WHAT_YOU_PAY_RULES: verifiable rules, no worn-out 'taxa zero' slogan", () => {
  const allText = trust.WHAT_YOU_PAY_RULES.map((rule) => rule.ruleTitle + " " + rule.ruleText).join(" ").toLowerCase();
  assert.ok(!allText.includes("taxa zero"));
  ["exclusividade", "30 dias", "multa", "whatsapp"].forEach((word) => assert.ok(allText.includes(word), word));
});

test("applyClosedTodayToBusiness: closed only on the marked day, real hours kept, reopen restores them", () => {
  const closedResult = daily.applyClosedTodayToBusiness(DONA_CIDA, "2026-12-07", MONDAY_NOON);
  assert.equal(closedResult.code, "SUCCESS_CLOSED_TODAY");
  assert.deepEqual(closedResult.business.weeklyHours.mon, []);
  assert.equal(getBusinessOpenStatus(closedResult.business.weeklyHours, MONDAY_NOON).isOpenNow, false);
  assert.equal(checkBusinessAcceptsOrderNow(closedResult.business.weeklyHours, MONDAY_NOON).code, "ERROR_BUSINESS_CLOSED");
  assert.deepEqual(DONA_CIDA.weeklyHours.mon, [["08:00", "17:00"]], "the original is not mutated");
  const nextDay = daily.applyClosedTodayToBusiness(DONA_CIDA, "2026-12-07", TUESDAY_NOON);
  assert.equal(nextDay.code, "SUCCESS_NOT_CLOSED_TODAY");
  const reopened = daily.reopenBusinessToday(closedResult.business);
  assert.deepEqual(reopened.business.weeklyHours.mon, [["08:00", "17:00"]]);
  assert.equal(reopened.business.closedTodayOn, undefined);
});

test("resolveProductOwnerTags: 'feito hoje' expires the next day; allergens and portions come from the store", () => {
  const bolo = DONA_CIDA.menuSections[0].products[0];
  const todayTags = daily.resolveProductOwnerTags(bolo, "2026-12-07", MONDAY_NOON).tags.map((tag) => tag.tagLabel);
  assert.deepEqual(todayTags, ["feito hoje", "serve 12", "contém glúten, leite e ovo"]);
  const tomorrowTags = daily.resolveProductOwnerTags(bolo, "2026-12-07", TUESDAY_NOON).tags.map((tag) => tag.tagLabel);
  assert.ok(!tomorrowTags.includes("feito hoje"));
  const unknown = daily.resolveProductOwnerTags({ ownerTags: { allergens: ["unknown"], serves: 99 } }, "", MONDAY_NOON);
  assert.deepEqual(unknown.tags, []);
});

test("resolveLeftoverOffer: seed counts as today's, expires at pickup time, never for pharmacies", () => {
  const active = daily.resolveLeftoverOffer(DONA_CIDA, null, MONDAY_NOON);
  assert.equal(active.code, "SUCCESS_OFFER_ACTIVE");
  assert.equal(active.pickupUntilLabel, "17h");
  assert.equal(daily.resolveLeftoverOffer(DONA_CIDA, null, MONDAY_EVENING).code, "ERROR_OFFER_EXPIRED");
  assert.equal(daily.resolveLeftoverOffer(GELADINHO, null, MONDAY_NOON).code, "ERROR_NO_OFFER");
  assert.equal(daily.resolveLeftoverOffer(DONA_CIDA, null, MONDAY_NOON, false).code, "ERROR_STORE_CLOSED", "closed store: no bag on show");
  const pharmacy = Object.assign({}, DEMO_PHARMACIES[0], { leftoverOfferSeed: DONA_CIDA.leftoverOfferSeed });
  assert.equal(daily.resolveLeftoverOffer(pharmacy, null, MONDAY_NOON).code, "ERROR_NOT_FOR_PHARMACY");
});

test("resolveLeftoverOffer: yesterday's saved offer is ignored; today's wins; zero left is 'acabou'", () => {
  const yesterday = { offerDate: "2026-12-06", quantityLeft: 9, contentText: "pães do dia", priceCents: 800, pickupUntil: "18:00" };
  assert.equal(daily.resolveLeftoverOffer(DONA_CIDA, yesterday, MONDAY_NOON).offer.quantityLeft, 6);
  const todayOut = Object.assign({}, yesterday, { offerDate: "2026-12-07", quantityLeft: 0 });
  assert.equal(daily.resolveLeftoverOffer(DONA_CIDA, todayOut, MONDAY_NOON).code, "SUCCESS_OFFER_SOLD_OUT");
  const invalid = Object.assign({}, yesterday, { offerDate: "2026-12-07", priceCents: 0 });
  assert.equal(daily.resolveLeftoverOffer(DONA_CIDA, invalid, MONDAY_NOON).code, "ERROR_INVALID_OFFER");
});

test("takeOneLeftoverBag never goes below zero; the message says what, price and pickup time", () => {
  const offer = { quantityLeft: 1, contentText: "pães do dia", priceCents: 800, pickupUntil: "18:00" };
  const taken = daily.takeOneLeftoverBag(offer);
  assert.equal(taken.offer.quantityLeft, 0);
  assert.equal(daily.takeOneLeftoverBag(taken.offer).code, "ERROR_OFFER_SOLD_OUT");
  const message = daily.buildLeftoverWhatsappMessage("Doces da Dona Cida", offer, "18h", "R$ 8,00").messageText;
  assert.match(message, /Sobrou hoje/);
  assert.match(message, /pães do dia, R\$ 8,00/);
  assert.match(message, /até as 18h/);
});

test("city moments: clock picks the moment; plantão before 10:30; open shops first", () => {
  assert.equal(moments.pickCurrentMomentSlug(MONDAY_NOON), "almoco");
  assert.equal(moments.pickCurrentMomentSlug(MONDAY_EVENING), "noite");
  assert.equal(moments.pickCurrentMomentSlug(new Date(2026, 11, 7, 7, 0)), "plantao");
  const statusOf = (business) => ({ isOpenNow: business.businessSlug === "sushi-hana-demo" });
  const night = moments.listMomentBusinesses("noite", DEMO_FOOD_BUSINESSES, statusOf);
  assert.equal(night.businesses[0].businessSlug, "sushi-hana-demo");
  assert.equal(night.openCount, 1);
  const duty = moments.listMomentBusinesses("plantao", DEMO_PHARMACIES, (business) => ({ isOnDuty: business.businessSlug === "farmacia-central-demo" }));
  assert.deepEqual(duty.businesses.map((business) => business.businessSlug), ["farmacia-central-demo"]);
  assert.equal(moments.listMomentBusinesses("nope", [], statusOf).code, "ERROR_UNKNOWN_MOMENT");
});

test("city picks: every demo pick points at a real shop; a pick for a missing shop is dropped", () => {
  const allBusinesses = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES);
  const findBySlug = (slug) => allBusinesses.find((business) => business.businessSlug === slug) || null;
  assert.equal(moments.listValidCityPicks(DEMO_CITY_PICKS, findBySlug).length, DEMO_CITY_PICKS.length);
  assert.equal(moments.listValidCityPicks([{ pickTitle: "X", businessSlug: "gone" }], findBySlug).length, 0);
});

test("wiring: the screens call the new pieces and none of them touches the cart", () => {
  const read = (fileName) => fs.readFileSync(path.join(__dirname, "..", fileName), "utf8");
  const businessPage = read("src/screen_business_page.js");
  ["buildStorePromiseSealHtml(", "buildStoreTrustHtml(", "buildLeftoverCardHtml(", "buildOwnerTagsHtml(", "wireStoreTrust("].forEach((call) => assert.ok(businessPage.includes(call), call));
  const home = read("src/screen_home.js");
  /* 12/12 simpler home: "Pra agora" and "Escolhas da cidade" left the home (same shops shown three times); "Sobrou hoje" stays. */
  assert.ok(home.includes("buildCityLeftoversHtml("));
  ["buildCityMomentsHtml(", "buildCityPicksHtml("].forEach((call) => assert.ok(!home.includes(call), call));
  assert.ok(read("src/screen_merchant_panel.js").includes("buildOwnerDailyHtml("));
  assert.ok(read("src/app_router.js").includes('"o-que-voce-paga"'));
  ["src/screen_store_trust.js", "src/screen_city_moments.js", "src/screen_owner_daily.js", "src/owner_daily_state.js"].forEach((fileName) => {
    assert.ok(!/addProductToCurrentCart|clearCurrentCartState|replaceCurrentCartState/.test(read(fileName)), fileName);
  });
  const indexHtml = read("index.html");
  ["store_trust_logic.js", "owner_daily_logic.js", "city_moments_logic.js", "owner_daily_state.js", "screen_store_trust.js", "screen_city_moments.js",
    "screen_owner_daily.js", "screen_what_you_pay.js", "styles_trust_daily.css"].forEach((fileName) => assert.ok(indexHtml.includes(fileName), fileName));
  assert.ok(indexHtml.indexOf("owner_daily_logic.js") < indexHtml.indexOf("owner_daily_state.js"));
});
