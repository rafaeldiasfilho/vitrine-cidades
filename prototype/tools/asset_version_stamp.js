"use strict";
/* Carimba ?v=<hash> em todos os CSS/JS locais de prototype/index.html.
   Rode depois de mudar qualquer arquivo em src/, styles/ ou data/ (o teste asset_version_guard avisa):
     node tools/asset_version_stamp.js */
const fs = require("node:fs");
const path = require("node:path");
const { listLocalAssetPaths, computeAssetVersion, stampAssetVersion } = require("./asset_version_logic.js");

const prototypeFolder = path.join(__dirname, "..");
const indexPath = path.join(prototypeFolder, "index.html");
const indexHtml = fs.readFileSync(indexPath, "utf8");
const assetContents = listLocalAssetPaths(indexHtml).map((assetPath) => fs.readFileSync(path.join(prototypeFolder, assetPath), "utf8"));
const assetVersion = computeAssetVersion(assetContents);
const stampedHtml = stampAssetVersion(indexHtml, assetVersion);
fs.writeFileSync(indexPath, stampedHtml);
console.log((stampedHtml === indexHtml ? "sem mudança" : "carimbado") + ": v=" + assetVersion);
