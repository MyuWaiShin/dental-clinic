// Tests for remembering where a page was opened from. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFrom, withFrom } from "./back";

test("only known places are remembered", () => {
  assert.equal(readFrom("today"), "today");
  assert.equal(readFrom("somewhere"), null);
  assert.equal(readFrom(undefined), null);
});

test("the note is added with ? or &, and only when there is one", () => {
  assert.equal(withFrom("/invoices/1", "today"), "/invoices/1?from=today");
  assert.equal(withFrom("/invoices/1?saved=created", "today"), "/invoices/1?saved=created&from=today");
  assert.equal(withFrom("/invoices/1", null), "/invoices/1");
});
