"use client";
// Drag and drop on the day view: drag a Booked appointment to another time
// or another dentist's column. The server checks it exactly like Edit /
// reschedule. If the new time is outside the dentist's hours, a window asks
// first; if it isn't allowed (busy, doesn't do this treatment…), a message
// says why and nothing moves. Works with a mouse (not on touch screens: use
// Edit / reschedule there).

import { X } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatMinutes } from "@/lib/dentists/schedule";
import { cn } from "@/lib/utils";
import { moveAppointmentAction } from "./actions";

type Dragged = { id: string; version: string };
type Target = { dentistId: string; start: number };

const Ctx = createContext<{
  dragging: Dragged | null;
  hover: Target | null;
  setDragging: (d: Dragged | null) => void;
  setHover: (t: Target | null) => void;
  drop: (t: Target) => void;
} | null>(null);

/** Wraps one day's grid. `date` is DD/MM/YYYY. */
export function DayDnD({ date, children }: { date: string; children: React.ReactNode }) {
  const t = useTranslations("calendar.dnd");
  const tErr = useTranslations("booking.formErrors");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [dragging, setDragging] = useState<Dragged | null>(null);
  const [hover, setHover] = useState<Target | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A move that needs "outside working hours: move anyway?"
  const [confirm, setConfirm] = useState<(Dragged & Target) | null>(null);
  const [pending, startMove] = useTransition();

  const move = (m: Dragged & Target, outsideOk: boolean) =>
    startMove(async () => {
      const r = await moveAppointmentAction({ id: m.id, version: m.version, date, startMinute: m.start, dentistId: m.dentistId, outsideOk });
      if ("ok" in r) {
        setError(null);
        router.refresh();
      } else if ("needsOutsideOk" in r) {
        setConfirm(m);
      } else {
        setError(tErr(r.error));
        router.refresh();
      }
    });

  const drop = (target: Target) => {
    const d = dragging;
    setDragging(null);
    setHover(null);
    if (d) move({ ...d, ...target }, false);
  };

  return (
    <Ctx.Provider value={{ dragging, hover, setDragging, setHover, drop }}>
      <div className={cn("flex flex-col gap-2", pending && "cursor-wait opacity-70")} aria-busy={pending}>
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-2">
              {error}
              <Button type="button" variant="ghost" size="sm" className="ml-auto" aria-label={tCommon("close")} onClick={() => setError(null)}>
                <X aria-hidden />
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {children}
      </div>
      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("outsideTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("outsideBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)}>
              {t("keep")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                const m = confirm!;
                setConfirm(null);
                move(m, true);
              }}
            >
              {t("moveAnyway")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  );
}

/** An appointment block that can be picked up (only when `canDrag`). */
export function DragBlock({
  id,
  version,
  canDrag,
  href,
  className,
  style,
  children,
}: {
  id: string;
  version: string;
  canDrag: boolean;
  href: string;
  className: string;
  style: React.CSSProperties;
  children: React.ReactNode;
}) {
  const ctx = useContext(Ctx)!;
  const t = useTranslations("calendar.dnd");
  const isDragged = ctx.dragging?.id === id;
  return (
    <Link
      href={href}
      draggable={canDrag}
      title={canDrag ? t("dragHint") : undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", id);
        e.dataTransfer.effectAllowed = "move";
        // After the browser has started the drag (changing it right away can cancel it).
        setTimeout(() => ctx.setDragging({ id, version }), 0);
      }}
      onDragEnd={() => {
        ctx.setDragging(null);
        ctx.setHover(null);
      }}
      className={cn(
        className,
        canDrag && "cursor-grab active:cursor-grabbing",
        // While something is dragged, blocks let the drop reach the time spots underneath.
        ctx.dragging && "pointer-events-none",
        isDragged && "opacity-40",
      )}
      style={style}
    >
      {children}
    </Link>
  );
}

/** One 15-minute spot: a link to book there, and a place to drop a dragged appointment. */
export function DropSlot({
  dentistId,
  start,
  href,
  label,
  style,
}: {
  dentistId: string;
  start: number;
  href: string;
  label: string;
  style: React.CSSProperties;
}) {
  const ctx = useContext(Ctx)!;
  const t = useTranslations("calendar.dnd");
  const isHover = ctx.hover?.dentistId === dentistId && ctx.hover.start === start;
  return (
    <Link
      href={href}
      aria-label={label}
      onDragOver={(e) => {
        if (!ctx.dragging) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!isHover) ctx.setHover({ dentistId, start });
      }}
      onDrop={(e) => {
        e.preventDefault();
        ctx.drop({ dentistId, start });
      }}
      className={cn(
        "group absolute inset-x-0 flex items-center px-2 text-xs text-muted-foreground",
        isHover ? "z-20 bg-primary/15 text-foreground ring-2 ring-primary/40" : "hover:bg-primary/5",
      )}
      style={style}
    >
      <span className={cn(isHover ? "inline" : "hidden group-hover:inline group-focus-visible:inline")}>
        {isHover ? t("moveHere", { time: formatMinutes(start) }) : `+ ${formatMinutes(start)}`}
      </span>
    </Link>
  );
}
