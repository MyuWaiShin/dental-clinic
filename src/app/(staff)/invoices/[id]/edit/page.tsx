// Change an invoice's lines and discount. Every change goes into the history.
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { listBookableTypes } from "@/lib/appointments/queries";
import { getInvoice } from "@/lib/invoices/queries";
import { invoiceLabel } from "@/lib/invoices/totals";
import { formatKyat } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { readFrom, withFrom } from "@/lib/back";
import { updateInvoiceAction } from "../../actions";
import { InvoiceForm } from "../../invoice-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function EditInvoicePage({ params, searchParams }: PageProps<"/invoices/[id]/edit">) {
  const staff = await getStaff();
  const { id } = await params;
  const from = readFrom((await searchParams).from);
  const inv = await getInvoice(id);
  if (!inv) notFound();

  const t = await getTranslations("invoice");
  const tForm = await getTranslations("invoiceForm");
  const tBack = await getTranslations("back");
  const bookingTypes = await listBookableTypes();
  // Lines from booking types that are no longer offered: their usual price is
  // still needed (to check the price), but they aren't offered for new lines.
  const missing = [...new Set(inv.items.map((i) => i.bookingTypeId).filter((x): x is string => !!x))].filter(
    (tid) => !bookingTypes.some((b) => b.id === tid),
  );
  const otherTypes = missing.length
    ? await prisma.bookingType.findMany({
        where: { id: { in: missing } },
        select: { id: true, name: true, priceKind: true, priceMin: true, priceMax: true },
      })
    : [];

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href={withFrom(`/invoices/${inv.id}`, from)} label={tBack("invoice")} />
        <div>
          <h1 className="text-2xl font-semibold">{t("editTitle", { number: invoiceLabel(inv.invoiceNumber) })}</h1>
          <p className="text-sm text-muted-foreground">{inv.patient.fullName}</p>
        </div>
        <InvoiceForm
          action={updateInvoiceAction.bind(null, inv.id)}
          bookingTypes={bookingTypes}
          otherTypes={otherTypes}
          appointmentPrice={
            inv.appointment
              ? {
                  bookingTypeId: inv.appointment.bookingTypeId,
                  priceKind: inv.appointment.priceKind,
                  priceMin: inv.appointment.priceMin,
                  priceMax: inv.appointment.priceMax,
                }
              : undefined
          }
          version={inv.updatedAt.toISOString()}
          cancelHref={withFrom(`/invoices/${inv.id}`, from)}
          from={from ?? undefined}
          submitLabel={tForm("save")}
          initialValues={{
            items: inv.items.map((i) => ({
              itemId: i.id,
              bookingTypeId: i.bookingTypeId ?? "",
              description: i.description,
              quantity: String(i.quantity),
              unitPrice: formatKyat(i.unitPrice),
              // A price already saved outside the range was confirmed then.
              rangeOk: "on",
            })),
            discountKind: inv.discountAmount === 0 ? "none" : inv.discountPercent !== null ? "percent" : "amount",
            discountValue:
              inv.discountAmount === 0 ? "" : inv.discountPercent !== null ? String(inv.discountPercent) : formatKyat(inv.discountAmount),
            discountReason: inv.discountReason ?? "",
          }}
        />
      </main>
    </>
  );
}
