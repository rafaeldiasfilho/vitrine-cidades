"use strict";
/* "Planos" screen: Grátis / Plus / Pro as a radio list; the chosen plan opens its feature list and links
   to the demo stores that show it (adapted from the pricing-plan-selector prompt). Prices: Plus 140, Pro 200 per month. */

var PLANS_SCREEN_SELECTED = "pro";
/* Only the panel features stay on the plan cards; the old effect-style features are now the gallery lines above. */
var PLAN_PANEL_FEATURE_LABELS = [MERCHANT_FEATURE_LABELS.sales_summary, MERCHANT_FEATURE_LABELS.weekly_stats, MERCHANT_FEATURE_LABELS.sales_reports];

function buildPlanCardHtml(planRow, planIndex, planRows) {
  var isSelected = planRow.planName === PLANS_SCREEN_SELECTED;
  var storesHtml = planRow.demoStores.map(function (demoStore) {
    var business = findDemoBusinessBySlug(demoStore.businessSlug);
    if (!business) { return ""; }
    return '<a class="plan-store-link" href="#/loja/' + escapeHtmlText(business.businessSlug) + '" style="' + buildStoreColorStyle(business) + '">' +
      '<span class="plan-store-emoji store-color-fill" aria-hidden="true">' + business.coverEmoji + "</span>" +
      '<span><span class="plan-store-name">' + escapeHtmlText(business.businessName) + "</span>" +
      '<span class="plan-store-effect">' + escapeHtmlText(demoStore.demoEffect) + "</span></span>" +
      '<span class="plan-demo-arrow" aria-hidden="true">→</span></a>';
  }).join("");
  return '<div class="plan-option plan-option-' + planRow.planName + (isSelected ? " is-selected" : "") + '">' +
    '<label class="plan-option-head"><input type="radio" name="plan-choice" value="' + planRow.planName + '"' + (isSelected ? " checked" : "") + ">" +
    '<span class="plan-option-radio" aria-hidden="true"></span>' +
    '<span class="plan-option-title"><span class="plan-option-name">' + escapeHtmlText(planRow.planLabel) + "</span>" +
    '<span class="plan-option-limit">' + escapeHtmlText(planRow.productLimitText) + "</span></span>" +
    '<span class="plan-option-price">' + (MERCHANT_PLAN_MONTHLY_PRICES[planRow.planName] === 0 ? "R$ 0" : "R$ " + MERCHANT_PLAN_MONTHLY_PRICES[planRow.planName] + " por mês") + "</span></label>" +
    '<div class="plan-option-body"' + (isSelected ? "" : " hidden") + ">" +
    '<p class="plan-option-lead">Aparência da loja neste plano:</p>' +
    '<ul class="plan-option-features">' + listStoreEffectPlanSummaryLines(planRow.planName).map(function (featureLabel) {
      return '<li><span class="plan-check" aria-hidden="true">✓</span>' + escapeHtmlText(featureLabel) + "</li>";
    }).join("") + "</ul>" +
    '<p class="plan-option-lead">' + (planIndex > 0 ? "No painel, além do " + escapeHtmlText(planRows[planIndex - 1].planLabel) + ":" : "No painel:") + "</p>" +
    '<ul class="plan-option-features">' + planRow.addedFeatureLabels.filter(function (featureLabel) { return PLAN_PANEL_FEATURE_LABELS.indexOf(featureLabel) !== -1; }).map(function (featureLabel) {
      return '<li><span class="plan-check" aria-hidden="true">✓</span>' + escapeHtmlText(featureLabel) + "</li>";
    }).join("") + "</ul>" +
    (storesHtml ? '<p class="plan-option-lead">Veja numa loja de exemplo:</p>' + storesHtml : "") + "</div></div>";
}

function renderPlansScreen(screenRootElement, routeParam) {
  /* #/planos/<plano> (the plan band on a demo store) opens that plan; plain #/planos keeps the last one chosen. */
  if (MERCHANT_PLAN_ORDER.indexOf(routeParam) !== -1) { PLANS_SCREEN_SELECTED = routeParam; }
  var planRows = buildPlanComparison(MERCHANT_PLAN_PRODUCT_LIMITS);
  screenRootElement.innerHTML = '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title">Planos para o seu comércio</h1></div>' +
    '<p class="muted-text plans-intro">Veja o que cada plano libera na aparência da loja e no painel. Cada um tem lojas de exemplo para você tocar e testar, e em "Aparência" você troca os efeitos.</p>' +
    '<fieldset class="plan-options"><legend class="visually-hidden">Planos</legend>' +
    planRows.map(function (planRow, planIndex) { return buildPlanCardHtml(planRow, planIndex, planRows); }).join("") + "</fieldset>" +
    '<p class="demo-footer-note">Farmácias ficam sem destaque, vídeo e story em qualquer plano (regra da Anvisa para propaganda de medicamentos). ' +
    "Tudo aqui é demonstração com lojas fictícias: nenhum plano é cobrado de verdade ainda.</p>" +
    '<div class="plans-try-look"><a class="ghost-button" href="#/aparencia">Testar os efeitos de cada plano em "Aparência"</a></div>';
  screenRootElement.querySelectorAll('input[name="plan-choice"]').forEach(function (radioInput) {
    radioInput.addEventListener("change", function () {
      PLANS_SCREEN_SELECTED = radioInput.value;
      screenRootElement.querySelectorAll(".plan-option").forEach(function (optionElement) {
        var isChosen = optionElement.classList.contains("plan-option-" + PLANS_SCREEN_SELECTED);
        optionElement.classList.toggle("is-selected", isChosen);
        var bodyElement = optionElement.querySelector(".plan-option-body");
        var wasHidden = bodyElement.hidden;
        bodyElement.hidden = !isChosen;
        if (isChosen && wasHidden && !readPrefersReducedMotion() && typeof bodyElement.animate === "function") {
          bodyElement.animate([{ opacity: 0, transform: "translateY(-6px)", filter: "blur(3px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 280, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)" });
        }
      });
    });
  });
}
