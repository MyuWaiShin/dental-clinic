// Shapes of the data passed between the patient forms and the server actions.
import type { AlertRow, AlertRowErrors, FieldError, PatientField } from "./validation";
import type { DuplicateMatch } from "./queries";

export type PatientFormState = {
  values?: Partial<Record<PatientField, string>>;
  errors?: Partial<Record<PatientField, FieldError>>;
  /** New patient only: the medical alert rows, and problems per row */
  alerts?: AlertRow[];
  alertErrors?: AlertRowErrors;
  /** Edit only: existing alerts ticked for removal */
  removeAlertIds?: string[];
  /** Possible duplicates the receptionist must look at before saving. */
  duplicates?: DuplicateMatch[];
  formError?: "saveFailed" | "notFound" | "isDeleted" | "changedElsewhere";
};
