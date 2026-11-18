// Shapes of the data passed between the booking form and the server actions.
import type { AppointmentField, AppointmentFieldError, AppointmentFormValues } from "./validation";
import type { AlertRow, AlertRowErrors, FieldError, PatientField } from "@/lib/patients/validation";
import type { DuplicateMatch } from "@/lib/patients/queries";

export type BookingFormError =
  | "saveFailed"
  | "patientNotFound"
  | "typeNotAvailable"
  | "dentistNotAvailable"
  | "notAllowed"
  | "dentistBusy"
  | "patientBusy"
  | "endsAfterMidnight"
  | "notEditable"
  | "changedElsewhere"
  | "inThePast";

export type BookingFormState = {
  values?: AppointmentFormValues;
  errors?: Partial<Record<AppointmentField, AppointmentFieldError>>;
  formError?: BookingFormError;
  /** The chosen dentist isn't working then: tick "book anyway" to continue */
  needsOutsideOk?: boolean;
  /** "New patient" on the form: what was typed, and any problems */
  newPatient?: Partial<Record<PatientField, string>>;
  patientErrors?: Partial<Record<PatientField, FieldError>>;
  alerts?: AlertRow[];
  alertErrors?: AlertRowErrors;
  /** Registered patients that look like the new one: check before continuing */
  duplicates?: DuplicateMatch[];
};

/** One row of the patient search on the booking form. */
export type PatientChoice = {
  id: string;
  fullName: string;
  patientNumber: number;
  phone: string;
  alerts: { kind: string; details: string }[];
};
