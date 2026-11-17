"use client";
// The Sort dropdown and the "only with medical alerts" tick-box. They sit
// inside the search form and send it as soon as they change, so there's no
// need to press Search again.

import { useTranslations } from "next-intl";
import { selectClass } from "@/components/form-field";
import { PATIENT_SORTS, type PatientSort } from "@/lib/patients/sort";

export function ListOptions({ sort, alertsOnly }: { sort: PatientSort; alertsOnly: boolean }) {
  const t = useTranslations("patients");
  const submit = (el: HTMLElement) => el.closest("form")?.requestSubmit();

  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t("sortLabel")}</span>
        <select
          name="sort"
          defaultValue={sort}
          onChange={(e) => submit(e.currentTarget)}
          className={`${selectClass} w-auto`}
        >
          {PATIENT_SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`sort.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="alerts"
          value="1"
          defaultChecked={alertsOnly}
          onChange={(e) => submit(e.currentTarget)}
          className="size-4"
        />
        {t("alertsOnly")}
      </label>
    </>
  );
}
