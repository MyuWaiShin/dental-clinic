// Shown when someone is signed in but their account has no role.
import { useTranslations } from "next-intl";
import { signOutAction } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

export default function NoAccessPage() {
  const t = useTranslations("noAccess");
  const tNav = useTranslations("nav");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("body")}</p>
      <form action={signOutAction}>
        <Button type="submit" variant="outline">
          {tNav("signOut")}
        </Button>
      </form>
    </main>
  );
}
