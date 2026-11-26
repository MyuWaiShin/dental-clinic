import { useTranslations } from "next-intl";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ClinicBrand } from "@/components/clinic-brand";
import { LanguageSwitch } from "@/components/language-switch";
import { SignInForm } from "./sign-in-form";

// The page shows the clinic's name and logo from the database, so it is made
// fresh on each visit (a change in Admin shows at once), like the staff pages.
export const instant = false;

export default function SignInPage() {
  const t = useTranslations("signIn");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-muted/30 p-4">
      {/* The clinic's own logo and name (Admin → Clinic details) */}
      <ClinicBrand size="lg" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SignInForm />
        </CardContent>
      </Card>
      {/* Staff can pick their language before signing in */}
      <LanguageSwitch />
    </main>
  );
}
