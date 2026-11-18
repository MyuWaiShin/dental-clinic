// Tests for formatting dates while typing. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDateTyping } from "./date-typing";

test("digits only: the / is added by itself", () => {
  assert.equal(formatDateTyping("1"), "1");
  assert.equal(formatDateTyping("11"), "11");
  assert.equal(formatDateTyping("111"), "11/1");
  assert.equal(formatDateTyping("1111"), "11/11");
  assert.equal(formatDateTyping("11112"), "11/11/2");
  assert.equal(formatDateTyping("11112002"), "11/11/2002");
});

test("typing the / yourself still works, including one-digit day or month", () => {
  assert.equal(formatDateTyping("11/"), "11/");
  assert.equal(formatDateTyping("1/2/2026"), "1/2/2026");
  assert.equal(formatDateTyping("11/112002"), "11/11/2002");
  assert.equal(formatDateTyping("11//11"), "11/11"); // a double / doesn't make an empty part
});

test("- and . and spaces become /", () => {
  assert.equal(formatDateTyping("11-11-2002"), "11/11/2002");
  assert.equal(formatDateTyping("11.11.2002"), "11/11/2002");
});

test("deleting works: removing the last digit doesn't put anything back", () => {
  assert.equal(formatDateTyping("11/1"), "11/1");
  assert.equal(formatDateTyping("11/"), "11/");
  assert.equal(formatDateTyping("11"), "11");
});

test("letters and anything after the year are dropped", () => {
  assert.equal(formatDateTyping("ab11c11d2002"), "11/11/2002");
  assert.equal(formatDateTyping("1111200299"), "11/11/2002");
  assert.equal(formatDateTyping(""), "");
});
