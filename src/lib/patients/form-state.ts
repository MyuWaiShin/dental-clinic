// Shapes of the data passed between the patient forms and the server actions.
import type { AlertField, FieldError, PatientField } from "./validation";
import type { DuplicateMatch } from "./queries";

export type PatientFormState = {
  values?: Partial<Record<PatientField, string>>;
  errors?: Partial<Record<PatientField, FieldError>>;
  /** Possible duplicates the receptionist must look at before saving. */
  duplicates?: DuplicateMatch[];
  formError?: "saveFailed" | "notFound" | "isDeleted" | "changedElsewhere";
};

export type AlertFormState = {
  errors?: Partial<Record<AlertField, FieldError>>;
  formError?: "saveFailed";
  /** Increases after each successful save, so the form can clear itself. */
  savedCount?: number;
};
