"use strict";
/* Bug 09/12 (comparação com a Especificação Mestra v1.1, aceita pelo dono): a farmácia mostrava lista de preços de
   remédios, a busca comparava o preço entre farmácias e a capa prometia "Sem receita e entrega em casa". A especificação
   (seção 9, gate regulatório) pede só diretório: endereço, telefone, horário e plantão, sem remédio como produto,
   sem preço, sem comparação e sem entrega, até haver parecer jurídico e sanitário. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("regressão: nenhuma farmácia de exemplo lista remédio, promete entrega ou fala de preço", () => {
  DEMO_PHARMACIES.forEach((pharmacy) => {
    assert.deepEqual(pharmacy.pharmacyProducts, [], pharmacy.businessName + " não pode listar produtos");
    assert.equal(pharmacy.deliveryAvailable, false, pharmacy.businessName + " não anuncia entrega");
    const brand = pharmacy.storeBrand || {};
    [pharmacy.shortDescription, brand.tagline, brand.kicker].forEach((shownText) => {
      assert.doesNotMatch(String(shownText || ""), /entrega|receita|pre[çc]o|rem[ée]dio|promo/i, pharmacy.businessName + ": " + shownText);
    });
  });
});

test("regressão: a página da farmácia e a busca não mostram preço nem comparação de remédio", () => {
  const businessPage = readProjectFile("src/screen_business_page.js");
  const searchScreen = readProjectFile("src/screen_category_and_search.js");
  assert.doesNotMatch(businessPage, /listPublicPharmacyProducts\(|Preços desta farmácia/);
  assert.match(businessPage, /buildPharmacyDirectoryNoteHtml\(business\)/);
  /* "Somente retirada no balcão. Fica pronto em ~30 min" sugeria pedido: a farmácia mostra o telefone no lugar. */
  assert.match(businessPage, /Array\.isArray\(business\.pharmacyProducts\) \? \["phone", business\.phoneLine\]/);
  assert.doesNotMatch(searchScreen, /searchPharmacyProductOffers\(|Preços nas farmácias|dipirona|Dipirona|Protetor solar/);
});
