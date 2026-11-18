// Shapes of the data passed between the dentist forms and the server actions.
import type { DentistField, DentistFieldError, ExceptionField, ShiftField, ShiftFormValues } from "./validation";

export type DentistFormState = {
  values?: Partial<Record<DentistField, string>>;
  errors?: Partial<Record<DentistField, DentistFieldError>>;
  formError?: "saveFailed" | "notFound" | "isDeleted" | "changedElsewhere";
  /** Making the dentist inactive: how many upcoming appointments they still have */
  upcomingCount?: number;
};

export type ShiftFormState = {
  /** What was typed, shown again after an error */
  values?: ShiftFormValues;
  errors?: Partial<Record<ShiftField, DentistFieldError>>;
  /** Weekdays (1-7) where the new times overlap hours already set */
  overlapDays?: number[];
  formError?: "saveFailed" | "notFound";
  /** Increases after each successful save, so the form can clear itself. */
  savedCount?: number;
};

/** An appointment that new leave would cover, as shown in the warning. */
export type LeaveConflict = { id: string; date: string; time: string; patient: string };

export type ExceptionFormState = {
  /** Leave over existing appointments: tick "add anyway" to continue */
  conflicts?: LeaveConflict[];
  values?: Partial<Record<ExceptionField | "wholeDay", string>>;
  errors?: Partial<Record<ExceptionField, DentistFieldError>>;
  formError?: "saveFailed" | "notFound" | "overlapsExtra";
  savedCount?: number;
};
