"use strict";
/* Storefront paint: each shop gets one enamel-paint colour for its awning stripes and sign board,
   like the painted facades of a small-town main street. White text sits on every colour (AA, tested). */

var FACADE_PAINT_COLORS = {
  zarcao: "#B23A1D",
  vinho: "#8C2447",
  turquesa: "#12697A",
  anil: "#2B4A96",
  bandeira: "#17603A",
  quaresmeira: "#6B3A8C",
  laca: "#A32A2A"
};

var FACADE_PAINT_BY_CATEGORY = {
  "lanchonetes": "zarcao",
  "comida-caseira": "vinho",
  "sorveterias": "turquesa",
  "japonesa": "laca",
  "farmacias": "bandeira"
};

/* Returns the hex colour for a shop: its own paint name if valid, else its category's, else the town green. */
function pickFacadePaintColor(business) {
  var safeBusiness = business || {};
  if (FACADE_PAINT_COLORS[safeBusiness.facadePaint]) { return FACADE_PAINT_COLORS[safeBusiness.facadePaint]; }
  var categoryPaint = FACADE_PAINT_BY_CATEGORY[safeBusiness.categorySlug];
  return FACADE_PAINT_COLORS[categoryPaint] || FACADE_PAINT_COLORS.bandeira;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { FACADE_PAINT_COLORS: FACADE_PAINT_COLORS, pickFacadePaintColor: pickFacadePaintColor };
}
