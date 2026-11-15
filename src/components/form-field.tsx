// One labelled form field with an optional hint and error message,
// linked together so screen readers read them out with the field.

export const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

export type FieldControlProps = {
  id: string;
  name: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

type Props = {
  id: string;
  name?: string;
  label: string;
  hint?: string;
  /** Text shown after the label for required fields, e.g. "(required)" */
  requiredLabel?: string;
  error?: string;
  className?: string;
  children: (props: FieldControlProps) => React.ReactNode;
};

export function FormField({ id, name = id, label, hint, requiredLabel, error, className, children }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="flex items-center gap-2 text-sm leading-none font-medium select-none">
        {label}
        {requiredLabel && <span className="text-xs font-normal text-muted-foreground">({requiredLabel})</span>}
      </label>
      {children({
        id,
        name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
