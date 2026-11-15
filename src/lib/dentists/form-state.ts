// Shapes of the data passed between the dentist forms and the server actions.
import type { DentistField, DentistFieldError, ExceptionField, ShiftField } from "./validation";

export type DentistFormState = {
  values?: Partial<Record<DentistField, string>>;
  errors?: Partial<Record<DentistField, DentistFieldError>>;
  formError?: "saveFailed" | "notFound" | "isDeleted" | "changedElsewhere";
};

export type ShiftFormState = {
  errors?: Partial<Record<ShiftField, DentistFieldError>>;
  /** Weekdays (1-7) where the new times overlap hours already set */
  overlapDays?: number[];
  formError?: "saveFailed" | "notFound";
  /** Increases after each successful save, so the form can clear itself. */
  savedCount?: number;
};

export type ExceptionFormState = {
  values?: Partial<Record<ExceptionField | "wholeDay", string>>;
  errors?: Partial<Record<ExceptionField, DentistFieldError>>;
  formError?: "saveFailed" | "notFound" | "overlapsExtra";
  savedCount?: number;
};
