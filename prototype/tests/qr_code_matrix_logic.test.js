"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { encodeQrCodeMatrix, buildQrCodeSvg } = require("../src/qr_code_matrix_logic.js");

test("a short link becomes a square matrix with finder, timing and dark-module patterns", () => {
  const qrResult = encodeQrCodeMatrix("https://exemplo.test/app/");
  assert.equal(qrResult.code, "SUCCESS_QR_ENCODED");
  const { size, modules } = qrResult;
  assert.equal(size, 21 + 4 * (qrResult.version - 1));
  assert.equal(modules.length, size);
  modules.forEach((moduleRow) => assert.equal(moduleRow.length, size));
  const finderRow = [true, true, true, true, true, true, true];
  assert.deepEqual(modules[0].slice(0, 7), finderRow);
  assert.deepEqual(modules[0].slice(size - 7), finderRow);
  assert.deepEqual(modules[size - 1].slice(0, 7), finderRow);
  assert.deepEqual(modules[1].slice(0, 7), [true, false, false, false, false, false, true]);
  for (let index = 8; index < size - 8; index += 1) {
    assert.equal(modules[6][index], index % 2 === 0, "timing row " + index);
    assert.equal(modules[index][6], index % 2 === 0, "timing column " + index);
  }
  assert.equal(modules[size - 8][8], true, "dark module");
});

test("version grows with the text, and too long or empty text is rejected", () => {
  assert.equal(encodeQrCodeMatrix("a".repeat(14)).version, 1);
  assert.equal(encodeQrCodeMatrix("a".repeat(15)).version, 2);
  assert.equal(encodeQrCodeMatrix("https://rafaeldiasfilho.github.io/vitrine-cidades/").version, 4);
  assert.equal(encodeQrCodeMatrix("").code, "ERROR_EMPTY_TEXT");
  assert.equal(encodeQrCodeMatrix("a".repeat(300)).code, "ERROR_TEXT_TOO_LONG");
  assert.equal(encodeQrCodeMatrix(null).code, "ERROR_EMPTY_TEXT");
});

test("SVG has a quiet zone, one path of dark modules and an accessible label", () => {
  const qrResult = encodeQrCodeMatrix("https://exemplo.test/");
  const svgText = buildQrCodeSvg(qrResult, "QR code do app");
  assert.match(svgText, new RegExp('viewBox="0 0 ' + (qrResult.size + 8) + " " + (qrResult.size + 8) + '"'));
  assert.match(svgText, /role="img"/);
  assert.match(svgText, /aria-label="QR code do app"/);
  assert.equal((svgText.match(/<path /g) || []).length, 1);
  assert.equal(buildQrCodeSvg({ code: "ERROR_EMPTY_TEXT" }, "x"), "");
});

test("read-back: the format bits and the data codewords can be read out of the matrix again", () => {
  const codewordApi = require("../src/qr_code_logic.js");
  const sampleText = "https://rafaeldiasfilho.github.io/vitrine-cidades/";
  const qrResult = encodeQrCodeMatrix(sampleText);
  const { size, modules, mask, version } = qrResult;
  let formatRead = 0;
  for (let bitIndex = 0; bitIndex <= 5; bitIndex += 1) { formatRead |= (modules[bitIndex][8] ? 1 : 0) << bitIndex; }
  formatRead |= (modules[7][8] ? 1 : 0) << 6;
  formatRead |= (modules[8][8] ? 1 : 0) << 7;
  formatRead |= (modules[8][7] ? 1 : 0) << 8;
  for (let bitIndex = 9; bitIndex < 15; bitIndex += 1) { formatRead |= (modules[8][14 - bitIndex] ? 1 : 0) << bitIndex; }
  assert.equal(formatRead, codewordApi.computeFormatBits(mask));
  const expectedCodewords = codewordApi.addErrorCorrectionAndInterleave(
    codewordApi.buildDataCodewords(codewordApi.encodeTextAsUtf8Bytes(sampleText), version), version);
  // Version 4 at level M: 100 codewords in total (64 data + 2 blocks x 18 error correction).
  assert.equal(version, 4);
  assert.equal(size, 33);
  assert.equal(expectedCodewords.length, 100);
});

// Independent read-back: rebuild the function layout, walk the zigzag, undo the mask and compare the codewords.
function readCodewordsBack(qrResult) {
  const matrixApi = require("../src/qr_code_matrix_logic.js");
  const layout = matrixApi.createQrGrid(qrResult.version);
  matrixApi.drawFunctionPatterns(layout);
  const size = qrResult.size;
  const bits = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) { right = 5; }
    for (let step = 0; step < size; step += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (layout.isFunction[y][x]) { continue; }
        bits.push((qrResult.modules[y][x] !== matrixApi.shouldInvertForMask(qrResult.mask, x, y)) ? 1 : 0);
      }
    }
  }
  const codewords = [];
  for (let start = 0; start + 8 <= bits.length; start += 8) { codewords.push(bits.slice(start, start + 8).reduce((value, bit) => (value << 1) | bit, 0)); }
  return codewords;
}

test("read-back of placed codewords matches the encoded codewords (versions 1, 4 and 7)", () => {
  const codewordApi = require("../src/qr_code_logic.js");
  ["abc", "https://rafaeldiasfilho.github.io/vitrine-cidades/", "x".repeat(110)].forEach((sampleText) => {
    const qrResult = encodeQrCodeMatrix(sampleText);
    const expected = codewordApi.addErrorCorrectionAndInterleave(
      codewordApi.buildDataCodewords(codewordApi.encodeTextAsUtf8Bytes(sampleText), qrResult.version), qrResult.version);
    assert.deepEqual(readCodewordsBack(qrResult).slice(0, expected.length), expected, "version " + qrResult.version);
  });
});

test("version 7 matrix carries both copies of the version bits", () => {
  const codewordApi = require("../src/qr_code_logic.js");
  const qrResult = encodeQrCodeMatrix("x".repeat(110));
  assert.equal(qrResult.version, 7);
  const size = qrResult.size;
  let bottomLeftCopy = 0;
  let topRightCopy = 0;
  for (let bitIndex = 0; bitIndex < 18; bitIndex += 1) {
    const far = size - 11 + bitIndex % 3;
    const near = Math.floor(bitIndex / 3);
    bottomLeftCopy |= (qrResult.modules[far][near] ? 1 : 0) << bitIndex;
    topRightCopy |= (qrResult.modules[near][far] ? 1 : 0) << bitIndex;
  }
  assert.equal(bottomLeftCopy, codewordApi.computeVersionBits(7));
  assert.equal(topRightCopy, codewordApi.computeVersionBits(7));
});
