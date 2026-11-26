// Admin only: add a dentist.
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { createDentistAction } from "../actions";
import { DentistForm } from "../dentist-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewDentistPage() {
  const staff = await requireAdmin();
  const t = await getTranslations("dentistForm");
  const tBack = await getTranslations("back");
  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/dentists" label={tBack("dentists")} />
        <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
        <DentistForm action={createDentistAction} cancelHref="/dentists" />
      </main>
    </>
  );
}
