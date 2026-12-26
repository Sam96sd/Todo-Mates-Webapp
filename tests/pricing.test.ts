import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSyp, roundToNearest, usdToSyp } from "../src/lib/pricing";

test("a 15 dollar product at 142 + 1 margin becomes 2,150", () => {
  assert.equal(usdToSyp(15, { rate: 143, roundTo: 50 }), 2150);
});

test("the owner's examples round to the nearest 50", () => {
  const examples = [[1890, 1900], [2180, 2200], [1160, 1150], [730, 750], [580, 600]];
  for (const [price, expected] of examples) assert.equal(roundToNearest(price, 50), expected);
});

test("halves go up, exact multiples stay, and nothing becomes free", () => {
  assert.equal(roundToNearest(725, 50), 750);
  assert.equal(roundToNearest(2150.0000000001, 50), 2150);
  assert.equal(roundToNearest(2160, 100), 2200);
  assert.equal(roundToNearest(10, 50), 50);
  assert.equal(roundToNearest(0, 50), 0);
});

test("formatting uses the same digits in both languages", () => {
  assert.equal(formatSyp(2150, "ar"), "2,150 ل.س");
  assert.equal(formatSyp(2150, "en"), "2,150 SYP");
});
