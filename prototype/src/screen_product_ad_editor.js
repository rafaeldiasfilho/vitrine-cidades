"use strict";
/* "Montar anúncio" in the owner panel: the owner dresses a product picture (photo, backdrop, colour, frame, seal,
   caption) and chooses whether it goes for the whole shop, the product's section or that product only.
   The preview changes as they tap; "Salvar" applies it to the menu. Demo: kept until the page reloads. */

var PRODUCT_AD_EDITOR_STATE = { businessSlug: null, productSlug: null, scopeName: "section" };

function buildAdChoiceGroupHtml(groupName, groupLabel, choices, selectedValue, isDisabled) {
  return '<fieldset class="ad-choice-group"' + (isDisabled ? " disabled" : "") + '><legend class="field-label">' + groupLabel + "</legend><div class=\"ad-chips\">" +
    choices.map(function (choice) {
      return '<label class="ad-chip' + (choice.swatch ? " ad-chip-swatch" : "") + '"' + (choice.swatch ? ' title="' + escapeHtmlText(choice.label) + '"' : "") + ">" +
        '<input type="radio" name="ad-' + groupName + '" value="' + escapeHtmlText(choice.value) + '"' + (choice.value === selectedValue ? " checked" : "") + ">" +
        (choice.swatch ? '<span class="ad-swatch" style="background:' + choice.swatch + '"></span><span class="visually-hidden">' + escapeHtmlText(choice.label) + "</span>"
          : "<span>" + escapeHtmlText(choice.label) + "</span>") + "</label>";
    }).join("") + "</div></fieldset>";
}

function listAdEditorChoices(mapObject, labelOverrides) {
  return Object.keys(mapObject).map(function (choiceValue) {
    return { value: choiceValue, label: (labelOverrides && labelOverrides[choiceValue]) || mapObject[choiceValue] };
  });
}

function buildAdEditorPreviewHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  return '<div class="ad-editor-card ad-frame-' + adView.frame + '"><div class="ad-editor-picture">' + buildProductAdPictureHtml(adView, "card") + "</div>" +
    '<div class="ad-editor-text"><strong>' + escapeHtmlText(menuProduct.productName) + '</strong> <span class="price-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span>" +
    '<span class="muted-text">' + escapeHtmlText(menuProduct.productDescription || "") + "</span></div></div>";
}

function buildAdPhotoRowHtml(business, menuProduct) {
  if (!isMerchantFeatureEnabled(business, "product_photos")) {
    if (arePlanScreensArchived()) { return '<p class="ad-photo-row muted-text">O emoji aparece no fundo que você escolher.</p>'; }
    return '<p class="ad-photo-row plan-feature-locked">🔒 Foto do produto no plano Plus. No Grátis o emoji aparece no fundo que você escolher.</p>';
  }
  var hasPhoto = Boolean(menuProduct.productPhoto && menuProduct.productPhoto.src);
  return '<div class="ad-photo-row"><label class="ghost-button ad-photo-pick">📷 ' + (hasPhoto ? "Trocar foto" : "Escolher foto") +
    '<input type="file" accept="image/*" id="ad-photo-input" class="visually-hidden"></label>' +
    '<span class="muted-text">' + (hasPhoto ? "Foto no anúncio." : "Sem foto: aparece o emoji.") + " Use “Minha foto inteira” para a foto ocupar tudo.</span></div>";
}

function buildProductAdEditorHtml(business) {
  if (PRODUCT_AD_EDITOR_STATE.businessSlug !== business.businessSlug) {
    PRODUCT_AD_EDITOR_STATE.businessSlug = business.businessSlug;
    PRODUCT_AD_EDITOR_STATE.productSlug = null;
  }
  var allProducts = business.menuSections.reduce(function (productList, menuSection) { return productList.concat(menuSection.products); }, []);
  if (allProducts.length === 0) { return ""; }
  var location = findMenuSectionOfProduct(business, PRODUCT_AD_EDITOR_STATE.productSlug) || findMenuSectionOfProduct(business, allProducts[0].productSlug);
  var menuProduct = location.menuProduct;
  PRODUCT_AD_EDITOR_STATE.productSlug = menuProduct.productSlug;
  var adView = resolveProductAd(business, menuProduct);
  var scopeName = PRODUCT_AD_EDITOR_STATE.scopeName;
  var productOptions = allProducts.map(function (oneProduct) {
    return '<option value="' + escapeHtmlText(oneProduct.productSlug) + '"' + (oneProduct.productSlug === menuProduct.productSlug ? " selected" : "") + ">" + escapeHtmlText(oneProduct.productName) + "</option>";
  }).join("");
  var toneChoices = Object.keys(PRODUCT_AD_TONES).map(function (toneName) { return { value: toneName, label: toneName, swatch: PRODUCT_AD_TONES[toneName] }; });
  var badgeChoices = listAdEditorChoices(PRODUCT_AD_BADGES, { none: "Nenhum", custom: "Escrever…" });
  var scopeChoices = [
    { value: "store", label: "a loja inteira" },
    { value: "section", label: "todos de " + location.menuSection.sectionName },
    { value: "product", label: "só este produto" }
  ];
  /* The shop's backdrop and seal stay as they are (the editor reads them), so the owner starts from what customers see. */
  return '<section class="ad-editor" id="ad-editor" aria-labelledby="ad-editor-title">' +
    '<h2 class="section-heading" id="ad-editor-title">Montar anúncio do produto</h2>' +
    '<p class="muted-text ad-editor-intro">Cada loja tem o seu jeito: escolha o fundo, a cor, o formato, um selo e uma frase. Vale para a loja toda, para uma seção ou só para um produto.</p>' +
    '<div class="field-group"><label class="field-label" for="ad-product-select">Produto</label><select id="ad-product-select" class="field-select">' + productOptions + "</select></div>" +
    '<div class="ad-editor-body"><div class="ad-editor-preview" id="ad-editor-preview" aria-live="polite">' + buildAdEditorPreviewHtml(business, menuProduct) + "</div>" +
    '<form class="ad-editor-form" id="ad-editor-form">' + buildAdPhotoRowHtml(business, menuProduct) +
    buildAdChoiceGroupHtml("backdrop", "Fundo", listAdEditorChoices(PRODUCT_AD_BACKDROPS), adView.backdrop) +
    buildAdChoiceGroupHtml("tone", "Cor", toneChoices, adView.tone) +
    buildAdChoiceGroupHtml("frame", "Formato (muda a lista toda, por isso vale para a loja ou a seção)", listAdEditorChoices(PRODUCT_AD_FRAMES), adView.frame, scopeName === "product") +
    buildAdChoiceGroupHtml("badge", "Selo", badgeChoices, adView.badge) +
    '<div class="field-group ad-badge-text"' + (adView.badge === "custom" ? "" : " hidden") + '><label class="field-label" for="ad-badge-text">Texto do selo</label>' +
    '<input id="ad-badge-text" class="field-input" maxlength="' + PRODUCT_AD_TEXT_LIMITS.badgeText + '" value="' + escapeHtmlText(adView.badgeText) + '" placeholder="Ex.: Só sábado"></div>' +
    '<div class="field-group"><label class="field-label" for="ad-caption">Frase curta na foto</label>' +
    '<input id="ad-caption" class="field-input" maxlength="' + PRODUCT_AD_TEXT_LIMITS.caption + '" value="' + escapeHtmlText(adView.caption) + '" placeholder="Ex.: Feito na chapa"></div>' +
    buildAdChoiceGroupHtml("scope", "Aplicar em", scopeChoices, scopeName) +
    '<div class="ad-editor-actions"><button type="submit" class="primary-button">Salvar anúncio</button>' +
    '<a class="ghost-button" href="#/loja/' + escapeHtmlText(business.businessSlug) + '">Ver no cardápio</a></div></form></div></section>';
}

function readAdEditorForm(formElement) {
  function readRadio(groupName) { var checked = formElement.querySelector('input[name="ad-' + groupName + '"]:checked'); return checked ? checked.value : undefined; }
  return {
    scopeName: readRadio("scope") || "section",
    stylePatch: {
      backdrop: readRadio("backdrop"), tone: readRadio("tone"), frame: readRadio("frame"), badge: readRadio("badge"),
      badgeText: formElement.querySelector("#ad-badge-text").value, caption: formElement.querySelector("#ad-caption").value
    }
  };
}

function wireProductAdEditor(screenRootElement, onSaved) {
  var editorElement = screenRootElement.querySelector("#ad-editor");
  if (!editorElement) { return; }
  var formElement = editorElement.querySelector("#ad-editor-form");
  var previewElement = editorElement.querySelector("#ad-editor-preview");
  function currentBusiness() { return findDemoBusinessBySlug(PRODUCT_AD_EDITOR_STATE.businessSlug); }
  function draftBusiness() {
    var formValues = readAdEditorForm(formElement);
    var draftResult = setProductAdStyleInBusiness(currentBusiness(), formValues.scopeName, PRODUCT_AD_EDITOR_STATE.productSlug, formValues.stylePatch);
    return draftResult.code === "SUCCESS_AD_SAVED" ? draftResult.business : currentBusiness();
  }
  function refreshPreview() {
    var business = draftBusiness();
    previewElement.innerHTML = buildAdEditorPreviewHtml(business, findMenuSectionOfProduct(business, PRODUCT_AD_EDITOR_STATE.productSlug).menuProduct);
    editorElement.querySelector(".ad-badge-text").hidden = readAdEditorForm(formElement).stylePatch.badge !== "custom";
  }
  editorElement.querySelector("#ad-product-select").addEventListener("change", function (changeEvent) {
    PRODUCT_AD_EDITOR_STATE.productSlug = changeEvent.target.value;
    onSaved(false);
  });
  formElement.addEventListener("input", function (inputEvent) {
    if (inputEvent.target.name === "ad-scope") {
      /* Keep what the owner already picked: only the frame group turns off for "só este produto". */
      PRODUCT_AD_EDITOR_STATE.scopeName = inputEvent.target.value;
      formElement.querySelector('input[name="ad-frame"]').closest("fieldset").disabled = inputEvent.target.value === "product";
    }
    refreshPreview();
  });
  var photoInput = formElement.querySelector("#ad-photo-input");
  if (photoInput) {
    photoInput.addEventListener("change", function () {
      var pickedFile = photoInput.files && photoInput.files[0];
      if (!pickedFile || !/^image\//.test(pickedFile.type)) { return; }
      var fileReader = new FileReader();
      fileReader.onload = function () {
        var business = currentBusiness();
        var updatedBusiness = Object.assign({}, business, { menuSections: business.menuSections.map(function (menuSection) {
          return Object.assign({}, menuSection, { products: menuSection.products.map(function (menuProduct) {
            return menuProduct.productSlug === PRODUCT_AD_EDITOR_STATE.productSlug ? Object.assign({}, menuProduct, { productPhoto: { src: String(fileReader.result), credit: "" } }) : menuProduct;
          }) });
        }) });
        replaceDemoFoodBusiness(updatedBusiness);
        onSaved(false);
        showToastMessage("Foto colocada no anúncio. Fica só neste aparelho até recarregar.");
      };
      fileReader.readAsDataURL(pickedFile);
    });
  }
  formElement.addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    var formValues = readAdEditorForm(formElement);
    var saveResult = setProductAdStyleInBusiness(currentBusiness(), formValues.scopeName, PRODUCT_AD_EDITOR_STATE.productSlug, formValues.stylePatch);
    if (saveResult.code !== "SUCCESS_AD_SAVED") { showToastMessage("Não deu para salvar esse anúncio."); return; }
    replaceDemoFoodBusiness(saveResult.business);
    onSaved(true);
    showToastMessage(formValues.scopeName === "store" ? "Pronto: a loja toda já aparece assim no cardápio." :
      formValues.scopeName === "section" ? "Pronto: a seção já aparece assim no cardápio." : "Pronto: o produto já aparece assim no cardápio.");
  });
}
