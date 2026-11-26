// Book an appointment (any staff member). Can be opened already filled in:
//   ?date=DD-MM-YYYY&time=540&dentist=<id>  from a slot on the calendar
//   ?patient=<id>                           from a patient's page
import { getTranslations } from "next-intl/server";
import { getStaff } from "@/lib/auth/staff";
import { formatCalendarDate, parseDayMonthYear, todayInClinic } from "@/lib/dates";
import { getPatientForBooking, listBookableTypes, listActiveDentists } from "@/lib/appointments/queries";
import { START_CHOICES } from "@/lib/appointments/validation";
import { calendarDayHref } from "@/lib/appointments/links";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { createAppointmentAction } from "../actions";
import { BookingForm } from "./booking-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewAppointmentPage({ searchParams }: PageProps<"/calendar/new">) {
  const staff = await getStaff();
  const t = await getTranslations("booking");
  const tBack = await getTranslations("back");
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string).slice(0, 40) : "");

  const parsed = str("date") ? parseDayMonthYear(str("date")) : null;
  const date = parsed?.ok && parsed.date >= todayInClinic() ? parsed.date : todayInClinic();
  const time = START_CHOICES.includes(Number(str("time"))) ? str("time") : "";

  const [bookingTypes, patient, dentists] = await Promise.all([
    listBookableTypes(),
    str("patient") ? getPatientForBooking(str("patient")) : null,
    listActiveDentists(),
  ]);

  const initialValues = {
    patientMode: "existing",
    patientId: patient?.id ?? "",
    bookingTypeId: "",
    date: formatCalendarDate(date),
    startMinute: time,
    dentistId: /^[0-9a-f-]{36}$/i.test(str("dentist")) ? str("dentist") : "",
    outsideOk: "",
    notes: "",
  };
  const formKey = JSON.stringify(initialValues);

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href={calendarDayHref(date, todayInClinic())} label={tBack("calendar")} />
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {/* The key starts a fresh form for every new slot clicked (another
            time, dentist or patient), instead of keeping the last one's choices. */}
        {bookingTypes.length === 0 ? (
          <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t("noBookingTypes")}</p>
        ) : (
          <BookingForm
            key={formKey}
            dentists={dentists}
            action={createAppointmentAction}
            bookingTypes={bookingTypes}
            initialPatient={patient ? { ...patient, alerts: patient.medicalAlerts } : null}
            initialValues={initialValues}
          />
        )}
      </main>
    </>
  );
}
