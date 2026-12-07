"use strict";
/* Merchant panel mock: a sold-out switch the customer side sees at once, and today's orders (examples). Demo only. */

var MERCHANT_PANEL_BUSINESS_SLUG = null;

function buildSampleOrderMessages(business) {
  var sampleProducts = pickSampleOrderProducts(business, 2);
  if (sampleProducts.length === 0) { return []; }
  var sampleOrders = [
    { customerName: "Cliente exemplo 1", deliveryMode: business.pickupAvailable ? "pickup" : "delivery", items: sampleProducts.slice(0, 1) },
    { customerName: "Cliente exemplo 2", deliveryMode: business.deliveryAvailable ? "delivery" : "pickup", items: sampleProducts }
  ];
  return sampleOrders.map(function (sampleOrder) {
    return buildOrderWhatsappMessage({
      cityName: DEMO_CITY.cityName, businessName: business.businessName, deliveryMode: sampleOrder.deliveryMode,
      deliveryAddressLine: "Rua de exemplo, 10", paymentMethodName: business.paymentMethods[0], customerName: sampleOrder.customerName,
      deliveryFeeCents: business.deliveryFeeCents, orderNoteText: "",
      items: sampleOrder.items.map(function (menuProduct) {
        return { productName: menuProduct.productName, unitPriceCents: menuProduct.priceCents, quantity: 1, selectedAddons: [], noteText: "" };
      })
    });
  }).filter(function (messageResult) { return messageResult.code === "SUCCESS_MESSAGE_BUILT"; });
}

function buildSampleOrdersHtml(business) {
  var sampleMessages = buildSampleOrderMessages(business);
  if (sampleMessages.length === 0) { return '<p class="muted-text">Sem pedidos de exemplo: todos os produtos estão marcados como esgotados.</p>'; }
  return sampleMessages.map(function (messageResult) {
    return '<div class="whatsapp-bubble" style="margin-bottom:10px">' +
      escapeHtmlText(messageResult.messageText).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>") + "</div>";
  }).join("");
}

function buildSoldOutSwitchesHtml(business) {
  return business.menuSections.map(function (menuSection) {
    return menuSection.products.map(function (menuProduct) {
      return '<label class="addon-option"><input type="checkbox" data-sold-out-slug="' + escapeHtmlText(menuProduct.productSlug) + '"' +
        (menuProduct.soldOut ? " checked" : "") + "> " + escapeHtmlText(menuProduct.productName) +
        ' <span class="sold-out-state" data-sold-out-state="' + escapeHtmlText(menuProduct.productSlug) + '">' +
        (menuProduct.soldOut ? "esgotado" : "disponível") + "</span></label>";
    }).join("");
  }).join("");
}

function replaceDemoFoodBusiness(updatedBusiness) {
  var businessIndex = DEMO_FOOD_BUSINESSES.findIndex(function (business) { return business.businessSlug === updatedBusiness.businessSlug; });
  if (businessIndex !== -1) { DEMO_FOOD_BUSINESSES[businessIndex] = updatedBusiness; }
}

/* MERCHANT_FEATURE_LABELS lives in plan_showcase_logic.js (shared with the "Planos" screen). */

function buildPlanFeaturesHtml(business) {
  return listMerchantPlanFeatures("pro").map(function (featureName) {
    var isEnabled = isMerchantFeatureEnabled(business, featureName);
    var minimumPlan = MERCHANT_PLAN_ORDER.filter(function (planName) { return listMerchantPlanFeatures(planName).indexOf(featureName) !== -1; })[0];
    return '<li class="plan-feature-row' + (isEnabled ? "" : " plan-feature-locked") + '">' + (isEnabled ? "✓ " : "🔒 ") +
      escapeHtmlText(MERCHANT_FEATURE_LABELS[featureName] || featureName) +
      (isEnabled ? "" : ' <span class="muted-text">(no ' + MERCHANT_PLAN_LABELS[minimumPlan] + ")</span>") + "</li>";
  }).join("");
}

function buildPlanSwitchHtml(business) {
  var currentPlan = resolveMerchantPlan(business).planName;
  var limitResult = checkMerchantProductLimit(business);
  var planOptions = MERCHANT_PLAN_ORDER.map(function (planName) {
    return '<option value="' + planName + '"' + (planName === currentPlan ? " selected" : "") + ">" + MERCHANT_PLAN_LABELS[planName] + "</option>";
  }).join("");
  return '<div class="plan-view-switch"><h2 class="section-heading">Plano da loja (simulação)</h2>' +
    '<div class="field-group"><label class="field-label" for="panel-plan-select">Ver como plano</label>' +
    '<select id="panel-plan-select" class="field-select">' + planOptions + "</select></div>" +
    '<p class="muted-text" style="margin:0 16px">' + limitResult.productCount + " produtos" +
    (limitResult.productLimit === null ? ", sem limite neste plano." : " de até " + limitResult.productLimit + " neste plano.") + "</p>" +
    '<ul class="plan-feature-list">' + buildPlanFeaturesHtml(business) + "</ul></div>";
}

function renderMerchantPanelScreen(screenRootElement) {
  var business = findDemoBusinessBySlug(MERCHANT_PANEL_BUSINESS_SLUG) || DEMO_FOOD_BUSINESSES[0];
  MERCHANT_PANEL_BUSINESS_SLUG = business.businessSlug;
  var businessOptions = DEMO_FOOD_BUSINESSES.map(function (foodBusiness) {
    return '<option value="' + escapeHtmlText(foodBusiness.businessSlug) + '"' + (foodBusiness.businessSlug === business.businessSlug ? " selected" : "") + ">" +
      escapeHtmlText(foodBusiness.businessName) + "</option>";
  }).join("");
  screenRootElement.innerHTML = '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title">Painel do dono</h1></div>' + buildOwnerAreaTabsHtml("menu", business.businessSlug) +
    '<div class="field-group"><label class="field-label" for="panel-business-select">Comércio (exemplo)</label>' +
    '<select id="panel-business-select" class="field-select">' + businessOptions + "</select></div>" +
    buildOwnerDailyHtml(business) +
    buildPlanSwitchHtml(business) +
    buildProductAdEditorHtml(business) +
    '<h2 class="section-heading">Acabou algum produto? Marque e pronto</h2>' +
    '<div class="business-list" style="padding:0 14px">' + buildSoldOutSwitchesHtml(business) + "</div>" +
    '<div style="text-align:center; margin:14px 0"><a class="ghost-button" href="#/loja/' + escapeHtmlText(business.businessSlug) + '">Ver como o cliente vê</a> <a class="ghost-button" href="#/divulgar">Folheto com QR code</a> <a class="ghost-button" href="#/planos">Comparar planos</a></div>' +
    '<h2 class="section-heading">Pedidos de hoje (exemplos)</h2>' +
    '<p class="muted-text" style="margin:0 16px">Os pedidos chegam no WhatsApp do comércio, já organizados assim:</p>' +
    '<div class="whatsapp-preview-backdrop" id="panel-sample-orders">' + buildSampleOrdersHtml(business) + "</div>" +
    '<div class="demo-footer-note">Simulação: as mudanças valem só até recarregar a página.</div>';

  wireOwnerDaily(screenRootElement, business, function () {
    var keptScrollY = window.scrollY;
    renderMerchantPanelScreen(screenRootElement);
    window.scrollTo(0, keptScrollY);
  });
  wireProductAdEditor(screenRootElement, function () {
    var keptScrollY = window.scrollY;
    renderMerchantPanelScreen(screenRootElement);
    window.scrollTo(0, keptScrollY);
  });
  document.getElementById("panel-business-select").addEventListener("change", function (changeEvent) {
    MERCHANT_PANEL_BUSINESS_SLUG = changeEvent.target.value;
    renderMerchantPanelScreen(screenRootElement);
  });
  document.getElementById("panel-plan-select").addEventListener("change", function (changeEvent) {
    var switchResult = setMerchantPlanInBusiness(findDemoBusinessBySlug(MERCHANT_PANEL_BUSINESS_SLUG), changeEvent.target.value);
    if (switchResult.code !== "SUCCESS_PLAN_UPDATED") { showToastMessage("Não deu para trocar o plano."); return; }
    replaceDemoFoodBusiness(switchResult.business);
    renderMerchantPanelScreen(screenRootElement);
    showToastMessage("Pronto: a loja agora aparece como plano " + MERCHANT_PLAN_LABELS[changeEvent.target.value] + ".");
  });
  screenRootElement.querySelectorAll("[data-sold-out-slug]").forEach(function (soldOutCheckbox) {
    soldOutCheckbox.addEventListener("change", function () {
      var productSlug = soldOutCheckbox.getAttribute("data-sold-out-slug");
      var toggleResult = setProductSoldOutInBusiness(findDemoBusinessBySlug(MERCHANT_PANEL_BUSINESS_SLUG), productSlug, soldOutCheckbox.checked);
      if (toggleResult.code !== "SUCCESS_SOLD_OUT_UPDATED") { showToastMessage("Não deu para atualizar esse produto."); return; }
      replaceDemoFoodBusiness(toggleResult.business);
      screenRootElement.querySelector('[data-sold-out-state="' + productSlug + '"]').textContent = soldOutCheckbox.checked ? "esgotado" : "disponível";
      document.getElementById("panel-sample-orders").innerHTML = buildSampleOrdersHtml(toggleResult.business);
      showToastMessage(soldOutCheckbox.checked ? "Pronto: os clientes já veem como esgotado." : "Pronto: o produto voltou para o cardápio.");
    });
  });
}
