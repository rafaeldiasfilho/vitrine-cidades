"use strict";
/* Bug 05/12 (Revisor de telas): a Farmácia Central ainda anunciava "manipulação", que saiu do protótipo no PR #5
   (só remédio sem receita fica na vitrine). Nenhum texto de farmácia pode prometer manipulação ou receita. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");

test("regressão: texto das farmácias não promete manipulação nem remédio de receita", () => {
  DEMO_PHARMACIES.forEach((pharmacy) => {
    const shownTexts = [pharmacy.businessName, pharmacy.shortDescription].concat((pharmacy.pharmacyProducts || []).map((product) => product.productName));
    shownTexts.forEach((shownText) => {
      assert.doesNotMatch(String(shownText || ""), /manipula|com receita|antibi[óo]tico/i, pharmacy.businessName + ": " + shownText);
    });
  });
});
