// Checking an uploaded logo. The file's own first bytes decide its type (not
// its name or what the browser says), so only real PNG, JPEG or WebP pictures
// are kept. SVG is not allowed: it can contain scripts. Tested in logo.test.ts.

export const MAX_LOGO_BYTES = 500 * 1024;
export type LogoType = "image/png" | "image/jpeg" | "image/webp";
export type LogoError = "logoMissing" | "logoTooBig" | "logoType";

export function detectLogoType(bytes: Uint8Array): LogoType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  // "RIFF" ... "WEBP"
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  return null;
}

export function checkLogo(bytes: Uint8Array): { ok: true; type: LogoType } | { ok: false; error: LogoError } {
  if (bytes.length === 0) return { ok: false, error: "logoMissing" };
  if (bytes.length > MAX_LOGO_BYTES) return { ok: false, error: "logoTooBig" };
  const type = detectLogoType(bytes);
  return type ? { ok: true, type } : { ok: false, error: "logoType" };
}
