// The languages the app can show, and the cookie that remembers which one
// this browser chose. No server-only code here, so the browser can use it too.

export const locales = ["en", "my"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Cookie holding the chosen language (one per browser, kept for a year). */
export const localeCookie = "locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}
