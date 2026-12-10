"use strict";
/* Hash route parsing. Pure: a malformed hash falls back to home instead of throwing. */

function parseRouteFromHash(hashText) {
  var homeRoute = { routeName: "", routeParam: "" };
  if (typeof hashText !== "string") { return Object.assign({ code: "ERROR_MALFORMED_ROUTE" }, homeRoute); }
  var hashParts = (hashText || "#/").replace(/^#\/?/, "").split("/");
  try {
    var parsedRoute = { code: "SUCCESS_ROUTE_PARSED", routeName: hashParts[0] || "", routeParam: decodeURIComponent(hashParts[1] || "") };
    /* A third piece (#/loja/<loja>/<produto>) is the product a shared link points to; it is present only when the link has one. */
    if (hashParts.length > 2 && hashParts[2] !== "") { parsedRoute.routeExtra = decodeURIComponent(hashParts[2]); }
    return parsedRoute;
  } catch (decodingError) {
    return Object.assign({ code: "ERROR_MALFORMED_ROUTE" }, homeRoute);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseRouteFromHash: parseRouteFromHash };
}
