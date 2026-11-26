// The "back to All …" link at the top of a page, back to its list.
// Same look everywhere, so staff always find the way back in the same place.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" /> {label}
    </Link>
  );
}
