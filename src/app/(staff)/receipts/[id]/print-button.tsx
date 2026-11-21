"use client";
// Opens the browser's print window for the receipt.
import { Button } from "@/components/ui/button";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      🖨 {label}
    </Button>
  );
}
