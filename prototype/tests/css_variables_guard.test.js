"use strict";
/* Guard (lesson guard-css-variables-with-a-test): every var(--x) used in CSS or JS must be defined in a stylesheet,
   and every token the dark theme overrides must also exist in the light tokens. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.join(__dirname, "..");
function readFilesIn(folderName, extension) {
  return fs.readdirSync(path.join(projectRoot, folderName)).filter((fileName) => fileName.endsWith(extension))
    .map((fileName) => fs.readFileSync(path.join(projectRoot, folderName, fileName), "utf8"));
}

test("every CSS variable used is defined", () => {
  const styleSources = readFilesIn("styles", ".css");
  const allSources = styleSources.concat(readFilesIn("src", ".js"));
  const definedNames = new Set();
  styleSources.forEach((source) => { for (const match of source.matchAll(/(--[a-z0-9-]+)\s*:/g)) { definedNames.add(match[1]); } });
  const undefinedNames = new Set();
  allSources.forEach((source) => {
    for (const match of source.matchAll(/var\(\s*(--[a-z0-9-]+)/g)) { if (!definedNames.has(match[1])) { undefinedNames.add(match[1]); } }
  });
  assert.deepEqual([...undefinedNames], []);
});

test("dark-theme tokens are a subset of the light tokens", () => {
  const baseSource = fs.readFileSync(path.join(projectRoot, "styles", "styles_base.css"), "utf8");
  const lightBlock = baseSource.slice(baseSource.indexOf(":root {"), baseSource.indexOf("}", baseSource.indexOf(":root {")));
  const darkBlock = baseSource.slice(baseSource.indexOf("@media (prefers-color-scheme: dark)"));
  const lightNames = new Set([...lightBlock.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]));
  const darkOnly = [...darkBlock.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]).filter((name) => !lightNames.has(name));
  assert.deepEqual(darkOnly, []);
});
