// Shapes of the data passed between the booking-type form and the server actions.
import type { BookingTypeField, BookingTypeFieldError, BookingTypeFormValues } from "./validation";

export type BookingTypeFormState = {
  values?: BookingTypeFormValues;
  errors?: Partial<Record<BookingTypeField, BookingTypeFieldError>>;
  formError?: "saveFailed" | "notFound" | "isDeleted" | "changedElsewhere";
};
