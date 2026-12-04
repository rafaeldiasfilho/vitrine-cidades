"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { computeReedSolomonRemainder, buildReedSolomonDivisor, computeFormatBits, computeVersionBits,
  listAlignmentPositions, countDataCodewords } = require("../src/qr_code_logic.js");

// Reference vector: "HELLO WORLD" version 1-M data codewords and their 10 error-correction codewords.
test("Reed-Solomon matches the published HELLO WORLD 1-M example", () => {
  const dataCodewords = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(computeReedSolomonRemainder(dataCodewords, buildReedSolomonDivisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test("format and version bits match the standard tables", () => {
  assert.equal(computeFormatBits(0), 0b101010000010010); // level M, mask 0
  assert.equal(computeFormatBits(5), 0b100000011001110); // level M, mask 5
  assert.equal(computeVersionBits(7), 0b000111110010010100);
  assert.deepEqual(listAlignmentPositions(1), []);
  assert.deepEqual(listAlignmentPositions(2), [6, 18]);
  assert.deepEqual(listAlignmentPositions(7), [6, 22, 38]);
  assert.deepEqual(listAlignmentPositions(10), [6, 28, 50]);
});

test("data capacity at level M matches the standard (byte mode needs 2 header bytes on v1-9)", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10].map(countDataCodewords), [16, 28, 44, 64, 86, 216]);
});
