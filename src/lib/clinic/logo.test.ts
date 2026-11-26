// Tests for checking an uploaded logo. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLogo, detectLogoType, MAX_LOGO_BYTES } from "./logo";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

test("the file's own bytes decide its type", () => {
  assert.equal(detectLogoType(png), "image/png");
  assert.equal(detectLogoType(jpeg), "image/jpeg");
  assert.equal(detectLogoType(webp), "image/webp");
  assert.equal(detectLogoType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'>")), null);
  assert.equal(detectLogoType(new TextEncoder().encode("GIF89a")), null);
});

test("empty, too big and other files are refused", () => {
  assert.deepEqual(checkLogo(new Uint8Array()), { ok: false, error: "logoMissing" });
  const big = new Uint8Array(MAX_LOGO_BYTES + 1);
  big.set(png);
  assert.deepEqual(checkLogo(big), { ok: false, error: "logoTooBig" });
  assert.deepEqual(checkLogo(new TextEncoder().encode("hello")), { ok: false, error: "logoType" });
  assert.deepEqual(checkLogo(png), { ok: true, type: "image/png" });
});
