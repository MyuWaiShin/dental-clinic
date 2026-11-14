"use client";
// The sign-in form. It runs in the browser so it can show "Signing in…"
// and error messages without reloading the page.

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { signInAction, type SignInState } from "../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initialState: SignInState = {};

export function SignInForm() {
  const t = useTranslations("signIn");
  const [state, formAction, pending] = useActionState(
    signInAction,
    initialState,
  );

  const emailError =
    state.error === "emailRequired" || state.error === "emailInvalid";
  const passwordError = state.error === "passwordRequired";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(`errors.${state.error}`)}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoFocus
          required
          defaultValue={state.email}
          // key resets the field to the returned value after each attempt
          key={state.email ?? ""}
          aria-invalid={emailError || undefined}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={passwordError || undefined}
        />
      </div>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
