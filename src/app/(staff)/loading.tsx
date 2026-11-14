// Shown for a moment while a signed-in page checks who is logged in.
import { useTranslations } from "next-intl";

export default function Loading() {
  const t = useTranslations("common");
  return <p className="p-4 text-muted-foreground">{t("loading")}</p>;
}
