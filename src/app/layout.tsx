import type { Metadata } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getClinicSettings } from "@/lib/clinic/settings";
import "./globals.css";

// The fonts are part of the app (not downloaded from Google when it starts),
// so pages look the same everywhere, also offline or on a slow connection.
// Geist (GeistSans, GeistMono) is for English letters and numbers.

// Burmese letters: Geist has none, so the browser uses this font for them.
// The browser only downloads it when a page actually shows Burmese text.
const notoMyanmar = localFont({
  src: [
    { path: "../../node_modules/@fontsource/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-500-normal.woff2", weight: "500" },
    { path: "../../node_modules/@fontsource/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-600-normal.woff2", weight: "600" },
    { path: "../../node_modules/@fontsource/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-myanmar",
  preload: false,
  display: "swap",
});

// The browser tab shows the clinic's own name (set under Admin → Clinic details).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  const clinic = await getClinicSettings().catch(() => null);
  return { title: clinic?.name ?? t("title"), description: t("description") };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // "en" or "my": tells the browser (and screen readers) the page's language.
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${GeistSans.variable} ${notoMyanmar.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Makes the translations available to components in the browser */}
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
