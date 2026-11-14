"use client";
// A button that asks "Are you sure?" before running a server action.
// Used for anything that hides or removes something.

import { useId, useState } from "react";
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
  const formId = useId();
  const [open, setOpen] = useState(false);
  const variant = destructive ? "destructive" : "default";

  return (
    <>
      {/* The confirm button below submits this (empty) form. */}
      <form id={formId} action={action} />
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger
          render={<Button variant={destructive ? "destructive" : "outline"} size={size} />}
        >
          {trigger}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{cancel}</AlertDialogCancel>
            <AlertDialogAction
              type="submit"
              form={formId}
              variant={variant}
              onClick={() => setOpen(false)}
            >
              {confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
