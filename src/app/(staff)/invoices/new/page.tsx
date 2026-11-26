// New invoice for a visit: /invoices/new?appointment=<id>. The treatment from
// the appointment is the first line (a fixed price filled in; a range price
// to be typed). Only once the patient has arrived, and once per appointment.
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { getAppointment, listBookableTypes } from "@/lib/appointments/queries";
import { getInvoiceForAppointment } from "@/lib/invoices/queries";
import { clinicDateAndMinute, formatCalendarDate } from "@/lib/dates";
import { formatKyat } from "@/lib/money";
import { patientLabel } from "@/lib/patients/format";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { readFrom, withFrom } from "@/lib/back";
import { createInvoiceAction } from "../actions";
import { InvoiceForm } from "../invoice-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewInvoicePage({ searchParams }: PageProps<"/invoices/new">) {
  const staff = await getStaff();
  const params = await searchParams;
  const appointmentId = typeof params.appointment === "string" ? params.appointment : "";
  const from = readFrom(params.from);
  const a = await getAppointment(appointmentId);
  if (!a) notFound();
  if (!["ARRIVED", "IN_TREATMENT", "COMPLETED"].includes(a.status)) redirect(`/calendar/appointments/${a.id}`);
  // Already invoiced: open that invoice instead.
  const existing = await getInvoiceForAppointment(a.id);
  if (existing) redirect(withFrom(`/invoices/${existing.id}`, from));

  const t = await getTranslations("invoice");
  const tForm = await getTranslations("invoiceForm");
  const tBack = await getTranslations("back");
  const bookingTypes = await listBookableTypes();
  const { date } = clinicDateAndMinute(a.startsAt);

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        {from ? (
          <BackLink href="/" label={tBack("today")} />
        ) : (
          <BackLink href={`/calendar/appointments/${a.id}`} label={tBack("appointment")} />
        )}
        <div>
          <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
          <p className="text-sm text-muted-foreground">
            {patientLabel(a.patient.patientNumber)} · {a.patient.fullName} · {formatCalendarDate(date)} · {a.dentist.name}
          </p>
        </div>
        <InvoiceForm
          action={createInvoiceAction.bind(null, a.id)}
          bookingTypes={bookingTypes}
          appointmentPrice={{ bookingTypeId: a.bookingType.id, priceKind: a.priceKind, priceMin: a.priceMin, priceMax: a.priceMax }}
          cancelHref={from ? "/" : `/calendar/appointments/${a.id}`}
          from={from ?? undefined}
          submitLabel={tForm("create")}
          initialValues={{
            items: [
              {
                itemId: "",
                bookingTypeId: a.bookingType.id,
                description: a.bookingType.name,
                quantity: "1",
                // The price it was booked with; a range price is typed in.
                unitPrice: a.priceKind === "FIXED" ? formatKyat(a.priceMin) : "",
                rangeOk: "",
              },
            ],
            discountKind: "none",
            discountValue: "",
            discountReason: "",
          }}
        />
      </main>
    </>
  );
}
