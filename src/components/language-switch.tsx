// "English | မြန်မာ": switches the language for this browser. The current
// language is shown in bold and can't be pressed again.
import { getLocale, getTranslations } from "next-intl/server";
import { setLocaleAction } from "@/app/locale-actions";
import { locales } from "@/i18n/locales";
import { cn } from "@/lib/utils";

export async function LanguageSwitch({ className }: { className?: string }) {
  const t = await getTranslations("language");
  const current = await getLocale();

  return (
    <nav aria-label={t("label")} className={cn("flex items-center gap-1 text-sm print:hidden", className)}>
      {locales.map((locale, i) => (
        <span key={locale} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden className="text-muted-foreground">|</span>}
          {locale === current ? (
            <span lang={locale} aria-current="true" className="px-1 font-semibold">
              {t(locale)}
            </span>
          ) : (
            <form action={setLocaleAction.bind(null, locale)}>
              <button
                type="submit"
                lang={locale}
                className="cursor-pointer px-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t(locale)}
              </button>
            </form>
          )}
        </span>
      ))}
    </nav>
  );
}
