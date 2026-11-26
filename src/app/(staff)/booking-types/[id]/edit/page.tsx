// Admin only: change a booking type, delete it, and see its history
// (including every price change: who, when, from what to what).
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { getBookingType, getBookingTypeHistory, listDentistChoices } from "@/lib/booking-types/queries";
import { durationKey, splitDuration } from "@/lib/booking-types/durations";
import { formatKyat } from "@/lib/money";
import { formatMoment } from "@/lib/dates";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deleteBookingTypeAction, updateBookingTypeAction } from "../../actions";
import { BookingTypeForm } from "../../booking-type-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

const FIELDS = ["name", "durationMinutes", "price", "priceKind", "priceMin", "priceMax", "color", "active", "restricted", "dentists"] as const;

export default async function EditBookingTypePage({ params }: PageProps<"/booking-types/[id]/edit">) {
  const staff = await requireAdmin();
  const { id } = await params;
  const bt = await getBookingType(id);
  if (!bt) notFound();
  if (bt.archivedAt) redirect("/admin/deleted-booking-types");

  const [dentists, history] = await Promise.all([listDentistChoices(), getBookingTypeHistory(id)]);
  const t = await getTranslations("bookingTypeForm");
  const tBack = await getTranslations("back");
  const tTypes = await getTranslations("bookingTypes");
  const tCommon = await getTranslations("common");

  const duration = (m: number) => tTypes(durationKey(m), splitDuration(m));
  // One history line for a change, e.g. "price: 20,000 MMK → 25,000 MMK".
  const describeChange = (field: string, before: unknown, after: unknown): string => {
    const label = (FIELDS as readonly string[]).includes(field) ? t(`field.${field}`) : field;
    // Amounts. ("price" is how changes were recorded before price ranges existed.)
    const money = (v: unknown) => (typeof v === "number" ? tTypes("amount", { amount: formatKyat(v) }) : tTypes("noUpperLimit"));
    if ((field === "priceMin" || field === "priceMax") && (typeof before === "number" || typeof after === "number")) {
      return `${label}: ${money(before)} → ${money(after)}`;
    }
    if (field === "priceKind" && typeof before === "string" && typeof after === "string") {
      return `${label}: ${t(`priceKind.${before === "RANGE" ? "RANGE" : "FIXED"}`)} → ${t(`priceKind.${after === "RANGE" ? "RANGE" : "FIXED"}`)}`;
    }
    if (field === "price" && typeof before === "number" && typeof after === "number") {
      return `${label}: ${tTypes("amount", { amount: formatKyat(before) })} → ${tTypes("amount", { amount: formatKyat(after) })}`;
    }
    if (field === "durationMinutes" && typeof before === "number" && typeof after === "number") {
      return `${label}: ${duration(before)} → ${duration(after)}`;
    }
    if ((field === "name" || field === "dentists") && typeof before === "string" && typeof after === "string") {
      return `${label}: ${before || tTypes("anyDentist")} → ${after || tTypes("anyDentist")}`;
    }
    return label;
  };

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/booking-types" label={tBack("bookingTypes")} />
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden className="size-5 rounded-full" style={{ backgroundColor: bt.color }} />
          <h1 className="text-2xl font-semibold">{t("editTitle", { name: bt.name })}</h1>
          <span className="ml-auto">
            <ConfirmAction
              action={deleteBookingTypeAction.bind(null, bt.id)}
              trigger={t("delete")}
              title={t("deleteTitle", { name: bt.name })}
              description={t("deleteBody", { name: bt.name })}
              confirm={t("delete")}
              cancel={tCommon("cancel")}
              destructive
            />
          </span>
        </div>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("priceChangeNote")}</p>

        <BookingTypeForm
          action={updateBookingTypeAction.bind(null, bt.id)}
          dentists={dentists}
          version={bt.updatedAt.toISOString()}
          initialValues={{
            name: bt.name,
            durationMinutes: String(bt.durationMinutes),
            priceKind: bt.priceKind,
            priceMin: formatKyat(bt.priceMin),
            priceMax: bt.priceMax === null ? "" : formatKyat(bt.priceMax),
            color: bt.color,
            active: bt.active ? "on" : "",
            restricted: bt.restricted ? "some" : "any",
            dentistIds: bt.dentists.map((l) => l.dentist.id),
          }}
        />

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
                  const changes =
                    h.action === "UPDATE" && h.changes && typeof h.changes === "object" && !Array.isArray(h.changes)
                      ? Object.entries(h.changes as Record<string, unknown>).map(([field, v]) =>
                          Array.isArray(v) ? describeChange(field, v[0], v[1]) : describeChange(field, null, null),
                        )
                      : [];
                  return (
                    <li key={String(h.id)} className="flex flex-col gap-0.5">
                      <span className="text-muted-foreground">
                        {t("historyItem", { date: formatMoment(h.at), who: h.actorName })}
                      </span>
                      <span>{t(`historyAction.${h.action}`)}</span>
                      {changes.length > 0 && (
                        <ul className="ml-4 list-disc">
                          {changes.map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                      )}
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
