"use client";
// The account menu at the right of the top bar: who is signed in, the
// language, and sign out, tucked behind one button so the bar stays tidy.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, Languages, LogOut } from "lucide-react";
import { signOutAction } from "@/app/auth/actions";
import { setLocaleAction } from "@/app/locale-actions";
import { locales } from "@/i18n/locales";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({ name, role }: { name: string; role: string }) {
  const t = useTranslations("nav");
  const tLang = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const changeLanguage = (next: string) =>
    startTransition(async () => {
      await setLocaleAction(next);
      router.refresh();
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("account")}
        disabled={pending}
        className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{name}</span>
        <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col">
            <span className="font-medium text-foreground">{name}</span>
            <span className="text-xs font-normal">{role}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-2">
            <Languages aria-hidden className="size-3.5" />
            {tLang("label")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={locale} onValueChange={(v) => v !== locale && changeLanguage(String(v))}>
            {locales.map((l) => (
              <DropdownMenuRadioItem key={l} value={l} lang={l}>
                {tLang(l)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => startTransition(() => signOutAction())}>
          <LogOut aria-hidden />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
