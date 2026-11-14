// Tells next-intl which language to use and where the text lives.
// For now the app is English only. In Step 8 we add Burmese ("my") and let
// each user pick their language; only this file needs to change for that.
import { getRequestConfig } from "next-intl/server";

export const defaultLocale = "en";

export default getRequestConfig(async () => {
  const locale = defaultLocale;
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: "Asia/Yangon",
  };
});
