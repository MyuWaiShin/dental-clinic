// Admin only: add a staff member (their sign-in email, a first password and
// their role). Public sign-up stays switched off; only the admin adds people.
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { createStaffAction } from "../actions";
import { NewStaffForm } from "../staff-forms";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function NewStaffPage() {
  const staff = await requireAdmin();
  const t = await getTranslations("staffAdmin");
  const tBack = await getTranslations("back");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/admin/staff" label={tBack("staff")} />
        <h1 className="text-2xl font-semibold">{t("newTitle")}</h1>
        <NewStaffForm action={createStaffAction} cancelHref="/admin/staff" />
      </main>
    </>
  );
}
