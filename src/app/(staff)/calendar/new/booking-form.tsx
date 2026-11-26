"use client";
// The booking form. Pick a patient (their medical alerts appear at once), a
// booking type, a date and start time; the app then lists the dentists, the
// suggested one first and already chosen. Busy dentists, and dentists who
// don't do this treatment, can't be chosen. A dentist who isn't working then
// can be chosen only after ticking "Book anyway".

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInput } from "@/components/date-input";
import { FormField, selectClass } from "@/components/form-field";
import { formatMinutes, isoWeekday } from "@/lib/dentists/schedule";
import { formatInterval } from "@/lib/dentists/format";
import { parseDayMonthYear, todayInClinic } from "@/lib/dates";
import { durationKey, splitDuration } from "@/lib/booking-types/durations";
import { priceText, type PriceInfo } from "@/lib/booking-types/price";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import { MedicalAlertRows } from "@/components/medical-alert-rows";
import { patientLabel } from "@/lib/patients/format";
import { START_CHOICES, type AppointmentFormValues } from "@/lib/appointments/validation";
import { calendarDayHref } from "@/lib/appointments/links";
import type { BookingFormState, PatientChoice } from "@/lib/appointments/form-state";
import type { RankedDentist } from "@/lib/appointments/availability";
import { dentistOptionsAction, findPatientsAction, findSlotsAction, patientForBookingAction, type SlotChoice } from "../actions";

type BookingType = PriceInfo & { id: string; name: string; color: string; durationMinutes: number };

type Props = {
  action: (prev: BookingFormState, formData: FormData) => Promise<BookingFormState>;
  bookingTypes: BookingType[];
  initialValues: AppointmentFormValues;
  initialPatient: PatientChoice | null;
  /** Rescheduling an existing appointment: its id and when it was last saved */
  editing?: { appointmentId: string; version: string };
  /** Active dentists, for "Find next available slot" with one dentist */
  dentists: { id: string; name: string; color: string }[];
};

export function BookingForm({ action, bookingTypes, initialValues, initialPatient, editing, dentists }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  // A new key after each answer from the server shows the values it sent back.
  return (
    <Fields
      key={JSON.stringify(state)}
      state={state}
      formAction={formAction}
      pending={pending}
      bookingTypes={bookingTypes}
      values={state.values ?? initialValues}
      initialPatient={initialPatient}
      editing={editing}
      dentists={dentists}
    />
  );
}

function Fields({
  state,
  formAction,
  pending,
  bookingTypes,
  values,
  initialPatient,
  editing,
  dentists,
}: {
  editing?: Props["editing"];
  dentists: Props["dentists"];
  state: BookingFormState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  bookingTypes: BookingType[];
  values: AppointmentFormValues;
  initialPatient: PatientChoice | null;
}) {
  const t = useTranslations("booking");
  const tTypes = useTranslations("bookingTypes");
  const tKind = useTranslations("alertKind");
  const tErr = useTranslations("fieldErrors");
  const tCommon = useTranslations("common");
  const tForm = useTranslations("patientForm");
  const tGender = useTranslations("gender");
  const tDay = useTranslations("weekday");
  const errors = state.errors ?? {};

  // ---- Patient: an existing one, or a new one registered right here ----
  const [mode, setMode] = useState<"existing" | "new">(values.patientMode === "new" ? "new" : "existing");
  const [patient, setPatient] = useState<PatientChoice | null>(
    initialPatient && initialPatient.id === values.patientId ? initialPatient : null,
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientChoice[] | null>(null);
  const [, startSearch] = useTransition();
  const newValues = state.newPatient ?? {};
  const patientErrors = state.patientErrors ?? {};

  // After a failed save, the form only knows the patient's id: load the rest.
  useEffect(() => {
    if (values.patientId && !patient) {
      patientForBookingAction(values.patientId).then((p) => p && setPatient(p));
    }
    // Only on first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The patient list: everyone A–Z as soon as it's shown; typing narrows it.
  const listShown = mode === "existing" && !patient;
  useEffect(() => {
    if (!listShown) return;
    let stale = false;
    const timer = setTimeout(
      () => {
        startSearch(async () => {
          const rows = await findPatientsAction(query.trim());
          if (!stale) setResults(rows);
        });
      },
      query.trim() ? 250 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, listShown]);

  const pickPatient = async (id: string) => {
    const full = await patientForBookingAction(id);
    if (full) {
      setMode("existing");
      setPatient(full);
      setQuery("");
    }
  };

  // ---- Booking type, date, time ----
  const [typeId, setTypeId] = useState(values.bookingTypeId);
  const [date, setDate] = useState(values.date);
  const [startMinute, setStartMinute] = useState(values.startMinute);
  const type = bookingTypes.find((b) => b.id === typeId) ?? null;
  const parsedDate = parseDayMonthYear(date);

  // ---- Dentists ----
  const [options, setOptions] = useState<RankedDentist[] | null>(null);
  const [dentistId, setDentistId] = useState(values.dentistId);
  // Chosen by a person (or from the calendar slot that was clicked): keep it.
  const [chosenByHand, setChosenByHand] = useState(values.dentistId !== "");
  const [outsideOk, setOutsideOk] = useState(values.outsideOk === "on");

  // ---- Find next available slot ----
  const [slotDentist, setSlotDentist] = useState("");
  const [slots, setSlots] = useState<SlotChoice[] | null>(null);
  const [searching, startSlotSearch] = useTransition();
  const findSlots = () =>
    startSlotSearch(async () => {
      setSlots(
        await findSlotsAction({
          bookingTypeId: typeId,
          date,
          dentistId: slotDentist,
          patientId: mode === "existing" ? (patient?.id ?? "") : "",
          exceptAppointmentId: editing?.appointmentId,
        }),
      );
    });
  const pickSlot = (s: SlotChoice) => {
    setDate(s.date);
    setStartMinute(String(s.start));
    setDentistId(s.dentistId);
    setChosenByHand(true);
    setSlots(null);
  };
  const ready = Boolean(type && parsedDate.ok && startMinute);

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    dentistOptionsAction({
      date,
      startMinute,
      bookingTypeId: typeId,
      patientId: mode === "existing" ? (patient?.id ?? "") : "",
      exceptAppointmentId: editing?.appointmentId,
    }).then((rows) => {
      if (stale) return;
      setOptions(rows);
      if (!rows) return;
      // Keep a dentist chosen by hand, unless they can't take this time any more.
      const current = rows.find((r) => r.id === dentistId);
      const blocked = !current || current.status === "busy" || current.status === "notAllowed";
      if (!chosenByHand || blocked) {
        setDentistId(rows.find((r) => r.suggested)?.id ?? "");
        setChosenByHand(false);
      }
    });
    return () => {
      stale = true;
    };
    // dentistId and chosenByHand are read, not watched: choosing a dentist shouldn't reload the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, date, startMinute, typeId, patient?.id, mode]);

  const picked = ready ? options?.find((o) => o.id === dentistId) : undefined;
  const chosen = picked && picked.status !== "busy" && picked.status !== "notAllowed" ? picked : undefined;
  const needsOutsideOk = chosen?.status === "outsideHours";
  const end = type && startMinute ? Number(startMinute) + type.durationMinutes : null;

  return (
    <form action={formAction} noValidate className="flex max-w-3xl flex-col gap-6">
      {state.formError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`formErrors.${state.formError}`)}</AlertDescription>
        </Alert>
      )}
      {Object.keys(errors).length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>{t("fixErrors")}</AlertDescription>
        </Alert>
      )}

      {/* 1. Patient: pick an existing one, or register a new one right here */}
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">{t("patient")}</h2>
        <input type="hidden" name="patientMode" value={mode} />
        <input type="hidden" name="patientId" value={mode === "existing" ? (patient?.id ?? "") : ""} />
        {editing && <input type="hidden" name="version" value={editing.version} />}
        {!editing && (
        <div role="radiogroup" aria-label={t("patient")} className="flex w-fit gap-1 rounded-lg border p-1">
          {(["existing", "new"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-md px-3 py-1 text-sm ${mode === m ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {t(`mode.${m}`)}
            </button>
          ))}
        </div>
        )}

        {mode === "existing" &&
          (patient ? (
            <div className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-muted-foreground">{patientLabel(patient.patientNumber)}</span>
                <span className="font-medium">{patient.fullName}</span>
                <span className="text-sm text-muted-foreground">{patient.phone}</span>
                {!editing && (
                  <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => setPatient(null)}>
                    {t("changePatient")}
                  </Button>
                )}
              </div>
              {/* Medical alerts, so they're seen before booking. */}
              {patient.alerts.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {patient.alerts.map((al, i) => (
                    <li key={i} className={`flex flex-wrap items-center gap-2 text-sm ${ALERT_CLASSES.item}`}>
                      <Badge className={ALERT_CLASSES.badge}><TriangleAlert aria-hidden className="size-3" /> {tKind(al.kind)}</Badge>
                      <span>{al.details}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="flex max-w-xl flex-col gap-1.5">
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("patientSearch")}
                aria-label={t("patientSearch")}
                aria-invalid={errors.patientId ? true : undefined}
                autoComplete="off"
              />
              {/* Everyone A–Z right away; typing narrows the list. Click a patient to choose them. */}
              {results === null ? (
                <p className="text-sm text-muted-foreground">{tCommon("loading")}</p>
              ) : results.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {query.trim() ? t("noPatientFound") : t("noPatientsYet")}{" "}
                  <button type="button" onClick={() => setMode("new")} className="underline underline-offset-4">
                    {t("registerNew")}
                  </button>
                </p>
              ) : (
                <ul className="flex max-h-72 flex-col divide-y overflow-y-auto rounded-lg border">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => pickPatient(p.id)}
                        className="flex w-full flex-wrap items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                      >
                        <span className="font-mono text-xs text-muted-foreground">{patientLabel(p.patientNumber)}</span>
                        <span className="font-medium">{p.fullName}</span>
                        <span className="text-muted-foreground">{p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {results !== null && results.length === 50 && (
                <p className="text-xs text-muted-foreground">{t("typeToNarrow")}</p>
              )}
              {errors.patientId && <p className="text-sm text-destructive">{t("choosePatient")}</p>}
            </div>
          ))}

        {mode === "new" && (
          <div className="flex flex-col gap-4 rounded-lg border p-4">
            {/* Maybe already registered? Then use that record instead of a copy. */}
            {state.duplicates && state.duplicates.length > 0 && (
              <div className="flex flex-col gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                <p className="font-medium">{tForm("duplicatesTitle")}</p>
                <ul className="flex flex-col gap-1.5">
                  {state.duplicates.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium">
                        {patientLabel(d.patientNumber)} · {d.fullName}
                      </span>
                      <span>{d.phone}</span>
                      {d.deleted ? (
                        <span className="text-xs">{tForm("duplicateDeleted")}</span>
                      ) : (
                        <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => pickPatient(d.id)}>
                          {t("useThisPatient")}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <label className="flex items-start gap-2 font-medium">
                  <input
                    type="checkbox"
                    name="acknowledgedDuplicates"
                    value={state.duplicates.map((d) => d.id).join(",")}
                    className="mt-0.5 size-4"
                  />
                  {tForm("duplicatesConfirm")}
                </label>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="fullName"
                label={tForm("fullName")}
                requiredLabel={tForm("required")}
                error={patientErrors.fullName && tErr(patientErrors.fullName)}
                className="sm:col-span-2"
              >
                {(p) => <Input {...p} defaultValue={newValues.fullName ?? ""} autoComplete="off" />}
              </FormField>
              <FormField
                id="phone"
                label={tForm("phone")}
                hint={tForm("phoneHint")}
                requiredLabel={tForm("required")}
                error={patientErrors.phone && tErr(patientErrors.phone)}
              >
                {(p) => <Input {...p} defaultValue={newValues.phone ?? ""} type="tel" inputMode="tel" autoComplete="off" />}
              </FormField>
              <FormField
                id="dateOfBirth"
                label={tForm("dateOfBirth")}
                hint={tForm("dateOfBirthHint")}
                error={patientErrors.dateOfBirth && tErr(patientErrors.dateOfBirth)}
              >
                {(p) => <DateInput {...p} defaultValue={newValues.dateOfBirth ?? ""} />}
              </FormField>
              <FormField id="gender" label={tForm("gender")} error={patientErrors.gender && tErr(patientErrors.gender)}>
                {(p) => (
                  <select {...p} defaultValue={newValues.gender ?? ""} className={selectClass}>
                    <option value="">{tCommon("notRecorded")}</option>
                    <option value="FEMALE">{tGender("FEMALE")}</option>
                    <option value="MALE">{tGender("MALE")}</option>
                    <option value="OTHER">{tGender("OTHER")}</option>
                  </select>
                )}
              </FormField>
            </div>
            <MedicalAlertRows initial={state.alerts} errors={state.alertErrors} />
            <p className="text-xs text-muted-foreground">{t("newPatientNote")}</p>
          </div>
        )}
      </section>

      {/* 2. What and when */}
      <section className="flex flex-wrap items-start gap-4">
        <FormField id="bookingTypeId" label={t("bookingType")} error={errors.bookingTypeId && tErr(errors.bookingTypeId)} className="w-64">
          {(p) => (
            <select {...p} value={typeId} onChange={(e) => setTypeId(e.target.value)} className={selectClass}>
              <option value="">{t("choose")}</option>
              {bookingTypes.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField id="date" label={t("date")} hint="DD/MM/YYYY" error={errors.date && tErr(errors.date)} className="w-40">
          {(p) => (
            <DateInput {...p} value={date} onValueChange={setDate} />
          )}
        </FormField>
        <FormField id="startMinute" label={t("startTime")} error={errors.startMinute && tErr(errors.startMinute)} className="w-32">
          {(p) => (
            <select {...p} value={startMinute} onChange={(e) => setStartMinute(e.target.value)} className={selectClass}>
              <option value="">{t("choose")}</option>
              {START_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {formatMinutes(m)}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </section>
      {type && (
        <p className="-mt-3 text-sm text-muted-foreground">
          {tTypes(durationKey(type.durationMinutes), splitDuration(type.durationMinutes))}
          {end !== null && ` · ${formatInterval(Number(startMinute), end)}`}
          {" · "}
          {(() => {
            const p = priceText(type);
            return tTypes(p.key, p.values);
          })()}
        </p>
      )}

      {/* Not sure when? The earliest free times for this booking type. */}
      <div className="-mt-2 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!type || searching} onClick={findSlots}>
            {searching ? tCommon("loading") : t("findSlot")}
          </Button>
          <select
            aria-label={t("findSlotWith")}
            value={slotDentist}
            onChange={(e) => {
              setSlotDentist(e.target.value);
              setSlots(null);
            }}
            className={`${selectClass} h-7 w-auto`}
          >
            <option value="">{t("anyDentist")}</option>
            {dentists.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          {!type && <span className="text-xs text-muted-foreground">{t("findSlotNeedsType")}</span>}
        </div>
        {slots !== null &&
          (slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noSlots")}</p>
          ) : (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("findSlot")}>
              {slots.map((s) => {
                const d = parseDayMonthYear(s.date);
                return (
                  <button
                    key={`${s.date}-${s.start}-${s.dentistId}`}
                    type="button"
                    onClick={() => pickSlot(s)}
                    className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted"
                  >
                    <span className="tabular-nums">
                      {d.ok ? tDay(`short.${isoWeekday(d.date)}`) : ""} {s.date.slice(0, 5)} {formatMinutes(s.start)}
                    </span>
                    <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="text-muted-foreground">{s.dentistName}</span>
                  </button>
                );
              })}
            </div>
          ))}
      </div>

      {/* 3. Dentist */}
      <fieldset className="flex flex-col gap-2" aria-describedby={errors.dentistId ? "dentist-error" : undefined}>
        <legend className="mb-1 text-sm font-medium">{t("dentist")}</legend>
        <input type="hidden" name="dentistId" value={chosen ? dentistId : ""} />
        {!ready ? (
          <p className="text-sm text-muted-foreground">{t("dentistFirst")}</p>
        ) : options === null ? (
          <p className="text-sm text-muted-foreground">{tCommon("loading")}</p>
        ) : options.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noDentists")}</p>
        ) : (
          <>
            {!options.some((o) => o.status === "available") && (
              <p className="text-sm text-muted-foreground">{t("nobodyAvailable")}</p>
            )}
            <div className="flex flex-col gap-1.5">
              {options.map((o) => {
                const blocked = o.status === "busy" || o.status === "notAllowed";
                return (
                  <label
                    key={o.id}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                      blocked ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer has-checked:border-foreground has-checked:bg-muted"
                    }`}
                  >
                    <input
                      type="radio"
                      name="dentistChoice"
                      value={o.id}
                      checked={dentistId === o.id}
                      disabled={blocked}
                      onChange={() => {
                        setDentistId(o.id);
                        setChosenByHand(true);
                      }}
                      className="size-4"
                    />
                    <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: o.color }} />
                    <span className="font-medium">{o.name}</span>
                    {o.suggested && <Badge variant="secondary">{t("suggested")}</Badge>}
                    {o.usual && <span className="text-xs text-muted-foreground">{t("usualDentist")}</span>}
                    <span className="ml-auto text-xs">{t(`status.${o.status}`)}</span>
                  </label>
                );
              })}
            </div>
          </>
        )}
        {errors.dentistId && (
          <p id="dentist-error" className="text-sm text-destructive">
            {tErr(errors.dentistId)}
          </p>
        )}
        {needsOutsideOk && (
          <label className="flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm dark:border-orange-800 dark:bg-orange-950/40">
            <input
              type="checkbox"
              name="outsideOk"
              checked={outsideOk}
              onChange={(e) => setOutsideOk(e.target.checked)}
              className="mt-0.5 size-4"
            />
            <span>
              <span className="font-medium">{t("outsideTitle")}</span>
              <span className="block text-muted-foreground">{t("outsideBody")}</span>
            </span>
          </label>
        )}
        {state.needsOutsideOk && !outsideOk && <p className="text-sm text-destructive">{t("outsideRequired")}</p>}
      </fieldset>

      {/* 4. Notes */}
      <FormField id="notes" label={t("notes")} hint={t("notesHint")} error={errors.notes && tErr(errors.notes)}>
        {(p) => (
          <textarea
            {...p}
            defaultValue={values.notes}
            rows={2}
            className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        )}
      </FormField>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending || (mode === "existing" && !patient) || !chosen || (needsOutsideOk && !outsideOk)}>
          {pending ? tCommon("saving") : editing ? t("saveChanges") : t("book")}
        </Button>
        <Link
          href={
            editing
              ? `/calendar/appointments/${editing.appointmentId}`
              : parsedDate.ok
                ? calendarDayHref(parsedDate.date, todayInClinic())
                : "/calendar"
          }
          className={buttonVariants({ variant: "outline" })}
        >
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}
