"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRouteFromHash } = require("../src/route_parsing_logic.js");

test("routes: home, store with slug, search", () => {
  assert.deepEqual(parseRouteFromHash(""), { code: "SUCCESS_ROUTE_PARSED", routeName: "", routeParam: "" });
  assert.deepEqual(parseRouteFromHash("#/loja/lanchonete-do-trevo"), { code: "SUCCESS_ROUTE_PARSED", routeName: "loja", routeParam: "lanchonete-do-trevo" });
  assert.equal(parseRouteFromHash("#/categoria/comida%20caseira").routeParam, "comida caseira");
  assert.equal(parseRouteFromHash("#/buscar").routeName, "buscar");
});

// 2026-12-02, bug: a malformed hash such as #/loja/%E0 threw URIError and left a blank screen.
// Root cause: decodeURIComponent without a guard.
test("bug malformed hash left a blank screen: parseRouteFromHash falls back to home", () => {
  const parsedRoute = parseRouteFromHash("#/loja/%E0");
  assert.equal(parsedRoute.code, "ERROR_MALFORMED_ROUTE");
  assert.equal(parsedRoute.routeName, "");
  assert.equal(parseRouteFromHash(null).routeName, "");
});
