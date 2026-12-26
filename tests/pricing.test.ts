import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSyp, roundUpTo, usdToSyp } from "../src/lib/pricing";

test("a 15 dollar product at 142 + 1 margin becomes 2,150", () => {
  assert.equal(usdToSyp(15, { rate: 143, roundStep: 10 }), 2150);
});

test("rounding goes up, and exact multiples stay put", () => {
  assert.equal(roundUpTo(2141, 10), 2150);
  assert.equal(roundUpTo(2150, 10), 2150);
  assert.equal(roundUpTo(2150.0000000001, 10), 2150);
  assert.equal(roundUpTo(2130, 50), 2150);
  assert.equal(usdToSyp(0.1, { rate: 100, roundStep: 1 }), 10);
});

test("formatting uses the same digits in both languages", () => {
  assert.equal(formatSyp(2150, "ar"), "2,150 ل.س");
  assert.equal(formatSyp(2150, "en"), "2,150 SYP");
});
