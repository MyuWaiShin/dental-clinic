// Picks the language for each page (from the browser's "locale" cookie) and
// loads its text. Anything missing from the Burmese file is filled in from
// English, so a gap shows English instead of breaking the page.
import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, isLocale, localeCookie, type Locale } from "./locales";

export { defaultLocale };

type Messages = { [key: string]: string | Messages };

const load = async (locale: Locale): Promise<Messages> =>
  (await import(`../../messages/${locale}.json`)).default;

/** English underneath, the chosen language on top. */
function withFallback(base: Messages, top: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(top)) {
    const under = base[key];
    out[key] =
      typeof value === "object" && typeof under === "object" ? withFallback(under, value) : value;
  }
  return out;
}

export default getRequestConfig(async () => {
  const chosen = (await cookies()).get(localeCookie)?.value;
  const locale: Locale = isLocale(chosen) ? chosen : defaultLocale;
  const english = await load("en");
  const messages = locale === "en" ? english : withFallback(english, await load(locale));
  return { locale, messages, timeZone: "Asia/Yangon" };
});
