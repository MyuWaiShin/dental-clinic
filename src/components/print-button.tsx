"use client";
// Opens the browser's print window (receipts, the daily summary).
import { Button } from "@/components/ui/button";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" onClick={() => window.print()}>
      🖨 {label}
    </Button>
  );
}
