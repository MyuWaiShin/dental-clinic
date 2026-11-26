// Admin only: add a booking type.
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { listDentistChoices } from "@/lib/booking-types/queries";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { createBookingTypeAction } from "../actions";
import { BookingTypeForm } from "../booking-type-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewBookingTypePage() {
  const staff = await requireAdmin();
  const t = await getTranslations("bookingTypeForm");
  const tBack = await getTranslations("back");
  const dentists = await listDentistChoices();
  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/booking-types" label={tBack("bookingTypes")} />
        <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
        <BookingTypeForm action={createBookingTypeAction} dentists={dentists} />
      </main>
    </>
  );
}
