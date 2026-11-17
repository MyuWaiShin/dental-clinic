// The colours of medical alerts, in one place so every screen agrees.
// All alerts (allergy, condition, medication, other) are orange. Only the
// alerts themselves are coloured, not the box around them, so they stand
// out without taking over the page.

export const ALERT_CLASSES = {
  /** One alert line: an orange stripe on the left and a light orange tint */
  item: "rounded-md border-l-4 border-orange-500 bg-orange-50 px-3 py-2 dark:border-orange-400 dark:bg-orange-950/40",
  badge: "border-transparent bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200",
};
