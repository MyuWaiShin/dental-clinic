"use client";
// Shown if something fails while loading or saving (for example, no internet).
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function StaffError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <main className="flex flex-col items-start gap-3 p-4">
      <h1 className="text-xl font-semibold">{t("errorTitle")}</h1>
      <p className="text-muted-foreground">{t("errorBody")}</p>
      <Button onClick={reset}>{t("tryAgain")}</Button>
    </main>
  );
}
