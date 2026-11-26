// Admin only: one staff account. Change the name or role, set a new
// password, deactivate or reactivate, and the history of these changes.
import { Notice } from "@/components/notice";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { getStaffAccount } from "@/lib/staff/accounts";
import { prisma } from "@/lib/prisma";
import { formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { setActiveAction, setPasswordAction, updateStaffAction } from "../actions";
import { StaffDetailsForm, StaffPasswordForm } from "../staff-forms";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const SAVED = ["created", "deactivated", "reactivated"] as const;
const ERRORS = ["notYourself", "notFound", "saveFailed"] as const;
const FIELDS = ["name", "role", "password"] as const;

export default async function StaffAccountPage({ params, searchParams }: PageProps<"/admin/staff/[id]">) {
  const staff = await requireAdmin();
  const { id } = await params;
  const query = await searchParams;
  const account = await getStaffAccount(id);
  if (!account) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "staff", entityId: id },
    orderBy: { at: "desc" },
    take: 50,
  });
  const t = await getTranslations("staffAdmin");
  const tBack = await getTranslations("back");
  const tCommon = await getTranslations("common");
  const isSelf = account.id === staff.id;
  const saved = SAVED.find((s) => s === query.saved);
  const error = ERRORS.find((e) => e === query.error);
  const savedText = { created: t("savedCreated"), deactivated: t("savedDeactivated"), reactivated: t("savedReactivated") };

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/admin/staff" label={tBack("staff")} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {account.name}
            {isSelf && <span className="ml-2 text-base font-normal text-muted-foreground">{t("you")}</span>}
          </h1>
          <Badge variant={account.active ? "secondary" : "outline"}>
            {account.active ? t("active") : t("inactive")}
          </Badge>
        </div>
        <p className="text-muted-foreground">{account.email}</p>

        <div className="flex max-w-2xl flex-col gap-4">
          {saved && (
            <Notice>{savedText[saved]}</Notice>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`formErrors.${error}`)}</AlertDescription>
            </Alert>
          )}
          {isSelf && <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">{t("selfNote")}</p>}
          {!account.role && account.active && (
            <Alert>
              <AlertDescription>{t("noRoleNotice")}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("detailsTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <StaffDetailsForm
                action={updateStaffAction.bind(null, account.id)}
                name={account.name}
                role={account.role}
                isSelf={isSelf}
              />
              <p className="text-xs text-muted-foreground">{t("emailFixed")}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("passwordTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">{t("passwordIntro")}</p>
              <StaffPasswordForm action={setPasswordAction.bind(null, account.id)} />
            </CardContent>
          </Card>

          {!isSelf && (
            <Card>
              <CardHeader>
                <CardTitle>{t("accessTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <p className="flex-1 text-sm">{account.active ? t("activeNotice") : t("inactiveNotice")}</p>
                {account.active ? (
                  <ConfirmAction
                    action={setActiveAction.bind(null, account.id, false)}
                    trigger={t("deactivate")}
                    title={t("deactivateTitle", { name: account.name })}
                    description={t("deactivateBody", { name: account.name })}
                    confirm={t("deactivate")}
                    cancel={tCommon("cancel")}
                    destructive
                  />
                ) : (
                  <ConfirmAction
                    action={setActiveAction.bind(null, account.id, true)}
                    trigger={t("reactivate")}
                    title={t("reactivateTitle", { name: account.name })}
                    description={t("reactivateBody", { name: account.name })}
                    confirm={t("reactivate")}
                    cancel={tCommon("cancel")}
                  />
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("historyTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {history.map((h) => {
                    const c = (h.changes ?? {}) as Record<string, unknown>;
                    const what = FIELDS.filter((f) => f in c).map((f) => t(`field.${f}`)).join(", ");
                    return (
                      <li key={String(h.id)} className="flex flex-wrap gap-x-3">
                        <span className="text-muted-foreground">
                          {formatMoment(h.at)} · {h.actorName}
                        </span>
                        <span>{t(`history.${h.action}`, { what: what || "—" })}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}
