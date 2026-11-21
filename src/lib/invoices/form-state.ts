// Shapes of the data passed between the invoice form and the server actions.
import type { InvoiceErrors, InvoiceFormValues } from "./validation";

export type InvoiceFormState = {
  values?: InvoiceFormValues;
  errors?: InvoiceErrors;
  formError?: "saveFailed" | "notFound" | "notAllowed" | "alreadyInvoiced" | "changedElsewhere" | "belowPaid";
  /** belowPaid: how much has been paid */
  paid?: number;
  /** When the appointment already has an invoice: that invoice */
  existingInvoiceId?: string;
};
