"use client";
// The staff account forms (admin only): add someone, change their details,
// set a new password.
import { Notice } from "@/components/notice";
import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, selectClass } from "@/components/form-field";
import { MIN_PASSWORD, type StaffField } from "@/lib/staff/validation";
import type { StaffRole } from "@/lib/auth/staff";
import type { StaffFormState } from "./actions";

type Action = (prev: StaffFormState, formData: FormData) => Promise<StaffFormState>;

function useStaffForm(action: Action) {
  const t = useTranslations("staffAdmin");
  const [state, formAction, pending] = useActionState(action, {});
  const err = (f: StaffField) => (state.errors?.[f] ? t(`errors.${state.errors[f]!}`, { min: MIN_PASSWORD }) : undefined);
  const formError = state.formError && (
    <Alert variant="destructive">
      <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
    </Alert>
  );
  return { t, state, formAction, pending, err, formError };
}

function RoleSelect({ defaultValue, p }: { defaultValue: string; p: object }) {
  const t = useTranslations("staffAdmin");
  const tRoles = useTranslations("roles");
  return (
    <select {...p} defaultValue={defaultValue} className={selectClass}>
      <option value="" disabled>
        {t("choose")}
      </option>
      <option value="receptionist">{tRoles("receptionist")}</option>
      <option value="admin">{tRoles("admin")}</option>
    </select>
  );
}

/** Password twice (new account, or a new password for an existing one). */
function PasswordFields({ err, label }: { err: (f: StaffField) => string | undefined; label: string }) {
  const t = useTranslations("staffAdmin");
  return (
    <>
      <FormField id="password" label={label} hint={t("passwordHint", { min: MIN_PASSWORD })} requiredLabel={t("required")} error={err("password")}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" />}
      </FormField>
      <FormField id="confirm" label={t("confirm")} requiredLabel={t("required")} error={err("confirm")}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" />}
      </FormField>
    </>
  );
}

export function NewStaffForm({ action, cancelHref }: { action: Action; cancelHref: string }) {
  const { t, state, formAction, pending, err, formError } = useStaffForm(action);
  const tCommon = useTranslations("common");
  const v = state.values ?? { name: "", email: "", role: "" };
  return (
    <form key={JSON.stringify(state)} action={formAction} noValidate className="flex max-w-md flex-col gap-5">
      {formError}
      <FormField id="name" label={t("name")} hint={t("nameHint")} requiredLabel={t("required")} error={err("name")}>
        {(p) => <Input {...p} defaultValue={v.name} autoComplete="off" />}
      </FormField>
      <FormField id="email" label={t("email")} hint={t("emailHint")} requiredLabel={t("required")} error={err("email")}>
        {(p) => <Input {...p} type="email" defaultValue={v.email} autoComplete="off" />}
      </FormField>
      <PasswordFields err={err} label={t("password")} />
      <FormField id="role" label={t("role")} hint={t("roleHint")} requiredLabel={t("required")} error={err("role")}>
        {(p) => <RoleSelect p={p} defaultValue={v.role} />}
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? t("creating") : t("create")}
        </Button>
        <Link href={cancelHref} className="inline-flex items-center px-3 text-sm text-muted-foreground hover:underline">
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}

export function StaffDetailsForm({
  action,
  name,
  role,
  isSelf,
}: {
  action: Action;
  name: string;
  role: StaffRole | null;
  isSelf: boolean;
}) {
  const { t, state, formAction, pending, err, formError } = useStaffForm(action);
  const tCommon = useTranslations("common");
  const tRoles = useTranslations("roles");
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {formError}
      {state.saved && (
        <Notice>{t("saved")}</Notice>
      )}
      <FormField id="name" label={t("name")} requiredLabel={t("required")} error={err("name")}>
        {(p) => <Input {...p} defaultValue={name} autoComplete="off" />}
      </FormField>
      {isSelf ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{t("role")}</span>
          <span>{role ? tRoles(role) : t("roleNone")}</span>
        </div>
      ) : (
        <FormField id="role" label={t("role")} hint={t("roleChangeNote")} requiredLabel={t("required")} error={err("role")}>
          {(p) => <RoleSelect p={p} defaultValue={role ?? ""} />}
        </FormField>
      )}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}

export function StaffPasswordForm({ action }: { action: Action }) {
  const { t, state, formAction, pending, err, formError } = useStaffForm(action);
  const tCommon = useTranslations("common");
  return (
    // A new key after each save empties the password boxes.
    <form key={JSON.stringify(state)} action={formAction} noValidate className="flex flex-col gap-4">
      {formError}
      {state.saved && (
        <Notice>{t("passwordSaved")}</Notice>
      )}
      <PasswordFields err={err} label={t("newPassword")} />
      <div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? tCommon("saving") : t("setPassword")}
        </Button>
      </div>
    </form>
  );
}
