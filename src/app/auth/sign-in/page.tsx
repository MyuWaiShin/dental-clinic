import { useTranslations } from "next-intl";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LanguageSwitch } from "@/components/language-switch";
import { SignInForm } from "./sign-in-form";

export default function SignInPage() {
  const t = useTranslations("signIn");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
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
