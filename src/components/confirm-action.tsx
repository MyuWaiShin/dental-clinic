"use client";
// A button that asks "Are you sure?" before running a server action.
// Used for anything that hides or removes something.
//
// Two safety points:
// - The button that opens the window is type="button", so it can never
//   submit a form by itself: the action only runs from the window's Confirm.
// - While the action runs, both window buttons are disabled, so a double
//   click can't run it twice.

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type Props = {
  action: () => Promise<void>;
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  cancel: string;
  destructive?: boolean;
  size?: "default" | "sm";
};

export function ConfirmAction({
  action,
  trigger,
  title,
  description,
  confirm,
  cancel,
  destructive = false,
  size = "default",
}: Props) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const variant = destructive ? "destructive" : "default";

  const run = () => {
    startTransition(async () => {
      await action();
      // Actions that go to another page (e.g. after deleting) never get here.
      setOpen(false);
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <AlertDialogTrigger
        render={<Button type="button" variant={destructive ? "destructive" : "outline"} size={size} />}
      >
        {trigger}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancel}</AlertDialogCancel>
          <AlertDialogAction type="button" variant={variant} disabled={pending} onClick={run}>
            {pending ? tCommon("working") : confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
