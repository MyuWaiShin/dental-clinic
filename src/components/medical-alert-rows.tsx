"use client";
// Medical alerts while registering a patient: one row per alert (type +
// details), "+ Add another medical alert" for more, X to remove a row.
// Rows left empty are ignored when saving. Used on the New patient page and
// on the booking form's "New patient".

import { X } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { ALERT_CLASSES } from "@/lib/patients/alert-style";
import type { AlertRow, AlertRowErrors } from "@/lib/patients/validation";

const KINDS = ["ALLERGY", "CONDITION", "MEDICATION", "OTHER"] as const;

export function MedicalAlertRows({
  initial,
  errors = {},
  current,
}: {
  initial?: AlertRow[];
  errors?: AlertRowErrors;
  /** Edit form: the patient's current alerts, shown first under the heading */
  current?: React.ReactNode;
}) {
  const t = useTranslations("alertRows");
  const tKind = useTranslations("alertKind");
  const tErr = useTranslations("fieldErrors");
  // Each row gets a lasting id, so removing one doesn't mix up the others.
  const [rows, setRows] = useState(() =>
    (initial && initial.length ? initial : [{ kind: "", details: "" }]).map((r, i) => ({ ...r, id: i })),
  );
  const [nextId, setNextId] = useState(rows.length);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">
        {t("title")} <span className="text-xs font-normal text-muted-foreground">({t("optional")})</span>
      </legend>
      <p className="-mt-1 text-xs text-muted-foreground">{t("hint")}</p>
      {current}
      {rows.map((row, i) => {
        const e = errors[i] ?? {};
        return (
          <div key={row.id} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <select
                name="alertKind"
                defaultValue={row.kind}
                aria-label={t("type")}
                aria-invalid={e.kind ? true : undefined}
                className={`${selectClass} w-40`}
              >
                <option value="">{t("choose")}</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {tKind(k)}
                  </option>
                ))}
              </select>
              <Input
                name="alertDetails"
                defaultValue={row.details}
                aria-label={t("details")}
                aria-invalid={e.details ? true : undefined}
                placeholder={t("placeholder")}
                autoComplete="off"
                className="min-w-48 flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t("remove")}
                onClick={() => {
                  if (rows.length > 1) {
                    setRows(rows.filter((r) => r.id !== row.id));
                  } else {
                    // The last row is emptied instead of removed (a fresh id clears it).
                    setRows([{ kind: "", details: "", id: nextId }]);
                    setNextId(nextId + 1);
                  }
                }}
              >
                <X aria-hidden />
              </Button>
            </div>
            {(e.kind || e.details) && (
              <p className="text-sm text-destructive">{e.kind ? t("needsType") : tErr(e.details!)}</p>
            )}
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setRows([...rows, { kind: "", details: "", id: nextId }]);
            setNextId(nextId + 1);
          }}
        >
          + {t("add")}
        </Button>
      </div>
    </fieldset>
  );
}

/**
 * Edit form: the patient's current medical alerts. "Remove" crosses one out
 * (with Undo); it is only removed when the form is saved, and stays in the
 * patient's history.
 */
export function ExistingAlertList({
  alerts,
  initialRemoved = [],
}: {
  alerts: { id: string; kind: string; details: string }[];
  initialRemoved?: string[];
}) {
  const t = useTranslations("alertRows");
  const tKind = useTranslations("alertKind");
  const [removed, setRemoved] = useState<string[]>(initialRemoved);
  if (alerts.length === 0) return null;

  return (
    <ul className="flex flex-col gap-1.5" aria-label={t("current")}>
      {alerts.map((a) => {
        const gone = removed.includes(a.id);
        return (
          <li
            key={a.id}
            className={`flex flex-wrap items-center gap-2 text-sm ${gone ? "rounded-md border border-dashed px-3 py-2 text-muted-foreground" : ALERT_CLASSES.item}`}
          >
            {gone && <input type="hidden" name="removeAlertId" value={a.id} />}
            <Badge className={gone ? "" : ALERT_CLASSES.badge} variant={gone ? "outline" : "default"}>
              {tKind(a.kind)}
            </Badge>
            <span className={gone ? "line-through" : "font-medium"}>{a.details}</span>
            {gone && <span className="text-xs">({t("willBeRemoved")})</span>}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => setRemoved(gone ? removed.filter((id) => id !== a.id) : [...removed, a.id])}
            >
              {gone ? t("undo") : t("removeExisting")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
