"use client";
// A DD/MM/YYYY box that adds the "/" by itself while typing (see
// src/lib/date-typing.ts). Use it for every date in the app.
// Works on its own (defaultValue) or controlled (value + onValueChange).

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { formatDateTyping } from "@/lib/date-typing";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "defaultValue" | "onChange" | "type"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

export function DateInput({ value, defaultValue = "", onValueChange, ...rest }: Props) {
  const [own, setOwn] = useState(defaultValue);
  const shown = value ?? own;
  return (
    <Input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={rest.placeholder ?? "DD/MM/YYYY"}
      maxLength={10}
      value={shown}
      onChange={(e) => {
        const next = formatDateTyping(e.target.value);
        if (value === undefined) setOwn(next);
        onValueChange?.(next);
      }}
    />
  );
}
