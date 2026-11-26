// The "Saved" box: the same look everywhere something was just saved or done.
import { CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function Notice({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm",
        className,
      )}
    >
      <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
