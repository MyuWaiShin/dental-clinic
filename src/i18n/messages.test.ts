// Checks the translation files against each other. Run with `npm test`.
// Every Burmese text must exist for every English one, be valid message
// syntax, and use the same placeholders ({name}, {amount}, …), so a
// translation can never drop a patient's name or an amount of money.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";

type Tree = { [key: string]: string | Tree };
const load = (locale: string): Tree =>
  JSON.parse(readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8"));

/** Every text in the file, keyed by its full name, e.g. "patients.title". */
function flatten(tree: Tree, prefix = "", out: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(tree)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[name] = value;
    else flatten(value, name, out);
  }
  return out;
}

/** The placeholder names a message uses, including inside plural choices. */
function placeholders(elements: MessageFormatElement[], out = new Set<string>()) {
  for (const el of elements) {
    if (el.type === TYPE.argument || el.type === TYPE.number || el.type === TYPE.date || el.type === TYPE.time) {
      out.add(el.value);
    } else if (el.type === TYPE.plural || el.type === TYPE.select) {
      out.add(el.value);
      for (const option of Object.values(el.options)) placeholders(option.value, out);
    } else if (el.type === TYPE.tag) {
      placeholders(el.children, out);
    }
  }
  return out;
}

const en = flatten(load("en"));
const my = flatten(load("my"));

test("Burmese has every English text, and nothing extra", () => {
  assert.deepEqual(
    Object.keys(en).filter((k) => !(k in my)),
    [],
    "missing in my.json",
  );
  assert.deepEqual(
    Object.keys(my).filter((k) => !(k in en)),
    [],
    "in my.json but not en.json",
  );
});

test("every text is valid and uses the same placeholders in both languages", () => {
  for (const [key, english] of Object.entries(en)) {
    const burmese = my[key];
    if (burmese === undefined) continue; // reported by the test above
    const a = [...placeholders(parse(english))].sort();
    const b = [...placeholders(parse(burmese))].sort();
    assert.deepEqual(b, a, `placeholders differ in ${key}`);
  }
});

test("no Burmese text is left empty", () => {
  const empty = Object.entries(my)
    .filter(([key, value]) => value.trim() === "" && en[key].trim() !== "")
    .map(([key]) => key);
  assert.deepEqual(empty, []);
});
