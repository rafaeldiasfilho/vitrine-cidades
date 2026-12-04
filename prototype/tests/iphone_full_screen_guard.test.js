"use strict";
/* Bug 2026-12-04 (iPhone): on a phone the app scrolled inside a box (.phone-screen with overflow auto and a
   fixed 100dvh height), so Safari never hid its bars and the screen felt like "a scroll inside the screen".
   On phones the document must scroll. No DOM runner in this stack: these text checks guard the CSS and the
   JS that depended on the inner scroller; the behaviour was checked in a simulated iPhone with Playwright. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

function readPhoneMediaBlock() {
  const baseSource = readProjectFile("styles/styles_base.css");
  const blockStart = baseSource.indexOf("@media (max-width: 520px)");
  assert.ok(blockStart > 0, "phone media query exists");
  const blockEnd = baseSource.indexOf("\n}\n", blockStart);
  return baseSource.slice(blockStart, blockEnd);
}

function readRule(cssBlock, selector) {
  const ruleStart = cssBlock.indexOf(selector + " {");
  assert.ok(ruleStart >= 0, selector + " rule exists in the phone block");
  return cssBlock.slice(ruleStart, cssBlock.indexOf("}", ruleStart));
}

test("bug iPhone scrolled inside a box: on phones the page scrolls, not .phone-screen", () => {
  const phoneBlock = readPhoneMediaBlock();
  const screenRule = readRule(phoneBlock, ".phone-screen");
  assert.match(screenRule, /overflow:\s*visible/);
  assert.match(screenRule, /height:\s*auto/);
  assert.match(screenRule, /min-height:\s*100dvh/);
  assert.doesNotMatch(screenRule, /(^|[\s;{])height:\s*100dvh/, "a fixed screen height brings the inner scroller back");
  assert.match(readRule(phoneBlock, ".phone-shell"), /overflow:\s*visible/, "overflow hidden on the shell breaks the sticky bottom bar");
  assert.match(readRule(phoneBlock, "body"), /background:\s*var\(--paper\)/, "the bounce at the ends shows the app colour");
});

test("bug iPhone scrolled inside a box: route changes and the menu tabs follow whichever element scrolls", () => {
  const routerSource = readProjectFile("src/app_router.js");
  const renderBody = routerSource.slice(routerSource.indexOf("function renderCurrentRoute"));
  assert.match(renderBody, /scrollAppToTop\(\);/);
  assert.match(routerSource, /function scrollAppToTop\(\) \{[\s\S]*?window\.scrollTo\(0, 0\);/);
  assert.match(routerSource, /function readAppScrollRoot\(\) \{[\s\S]*?getComputedStyle\(screenElement\)\.overflowY/);
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /root: readAppScrollRoot\(\)/);
  assert.doesNotMatch(businessSource, /querySelector\("\.phone-screen"\)/);
});

test("bug iPhone scrolled inside a box: an open product sheet still locks the page behind it", () => {
  assert.match(readProjectFile("styles/styles_base.css"), /html:has\(body\.sheet-open\) \{ overflow: hidden; \}|html:has\(body\.sheet-open\)[^{]*\{ overflow: hidden; \}/);
});
