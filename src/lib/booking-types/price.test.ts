// Tests for how prices are shown. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { priceText } from "./price";

test("priceText: fixed, range, from", () => {
  assert.deepEqual(priceText({ priceKind: "FIXED", priceMin: 25000, priceMax: null }), { key: "amount", values: { amount: "25,000" } });
  assert.deepEqual(priceText({ priceKind: "RANGE", priceMin: 1500000, priceMax: 4000000 }), {
    key: "amountRange",
    values: { min: "1,500,000", max: "4,000,000" },
  });
  assert.deepEqual(priceText({ priceKind: "RANGE", priceMin: 3000000, priceMax: null }), { key: "amountFrom", values: { min: "3,000,000" } });
});
