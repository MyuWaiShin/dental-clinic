// Reschedule or change a booked appointment: date, time, dentist, booking
// type, notes, with the same checks as booking. The patient stays the same
// (to book someone else, cancel this one and book again).
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { clinicDateAndMinute, formatCalendarDate } from "@/lib/dates";
import { getAppointment, getPatientForBooking, listBookableTypes, listActiveDentists } from "@/lib/appointments/queries";
import { canEdit } from "@/lib/appointments/status";
import { prisma } from "@/lib/prisma";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { updateAppointmentAction } from "../../../actions";
import { BookingForm } from "../../../new/booking-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function EditAppointmentPage({ params }: PageProps<"/calendar/appointments/[id]/edit">) {
  const staff = await getStaff();
  const { id } = await params;
  const a = await getAppointment(id);
  if (!a) notFound();
  if (!canEdit(a.status)) redirect(`/calendar/appointments/${id}`);

  const t = await getTranslations("appointment");
  const tBack = await getTranslations("back");
  const [types, patient, dentists] = await Promise.all([
    listBookableTypes(),
    getPatientForBooking(a.patient.id),
    listActiveDentists(),
  ]);
  // The type it was booked with stays in the list even if it was made inactive since.
  const bookingTypes = types.some((b) => b.id === a.bookingType.id)
    ? types
    : [
        ...types,
        await prisma.bookingType.findUniqueOrThrow({
          where: { id: a.bookingType.id },
          select: { id: true, name: true, color: true, durationMinutes: true, priceKind: true, priceMin: true, priceMax: true },
        }),
      ];
  const { date, minute } = clinicDateAndMinute(a.startsAt);

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href={`/calendar/appointments/${a.id}`} label={tBack("appointment")} />
        <h1 className="text-2xl font-semibold">{t("editTitle")}</h1>
        <BookingForm
          action={updateAppointmentAction.bind(null, a.id)}
          dentists={dentists}
          bookingTypes={bookingTypes}
          initialPatient={patient ? { ...patient, alerts: patient.medicalAlerts } : null}
          editing={{ appointmentId: a.id, version: a.updatedAt.toISOString() }}
          initialValues={{
            patientMode: "existing",
            patientId: a.patient.id,
            bookingTypeId: a.bookingType.id,
            date: formatCalendarDate(date),
            startMinute: String(minute),
            dentistId: a.dentist.id,
            outsideOk: a.outsideHours ? "on" : "",
            notes: a.notes ?? "",
          }}
        />
      </main>
    </>
  );
}
