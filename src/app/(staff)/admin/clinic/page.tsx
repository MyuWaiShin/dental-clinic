// Admin only: the clinic's own details, shown on receipts, and their history.
import { Notice } from "@/components/notice";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { getClinicHistory, getClinicSettings } from "@/lib/clinic/settings";
import { formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { updateClinicAction } from "./actions";
import { ClinicForm } from "./clinic-form";
import { LogoForm } from "./logo-form";
import { getLogoVersion } from "@/lib/clinic/logo-store";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const FIELDS = ["name", "address", "phone", "openingHours", "receiptFooter", "logo"] as const;

export default async function ClinicPage({ searchParams }: PageProps<"/admin/clinic">) {
  const staff = await requireAdmin();
  const query = await searchParams;
  const [clinic, history, logoVersion] = await Promise.all([getClinicSettings(), getClinicHistory(), getLogoVersion()]);
  const t = await getTranslations("clinic");
  const tBack = await getTranslations("back");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/admin" label={tBack("admin")} />
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("intro")}</p>
        {query.saved === "1" && (
          <Notice className="max-w-2xl">{t("saved")}</Notice>
        )}
        <ClinicForm
          action={updateClinicAction}
          version={clinic.updatedAt.toISOString()}
          initialValues={{
            name: clinic.name,
            address: clinic.address ?? "",
            phone: clinic.phone ?? "",
            openingHours: clinic.openingHours ?? "",
            receiptFooter: clinic.receiptFooter ?? "",
          }}
        />
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("logoTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <LogoForm logoVersion={logoVersion} />
          </CardContent>
        </Card>
        <Card className="max-w-2xl">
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
                  const fields = FIELDS.filter((f) => f in c).map((f) => t(`field.${f}`));
                  return (
                    <li key={String(h.id)} className="flex flex-wrap gap-x-3">
                      <span className="text-muted-foreground">
                        {formatMoment(h.at)} · {h.actorName}
                      </span>
                      <span>{t("historyChanged", { what: fields.join(", ") || "—" })}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
