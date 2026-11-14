// Home page for signed-in staff. The Today screen replaces this in Step 7.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { getStaff } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function HomePage() {
  const staff = await getStaff();
  const t = await getTranslations("home");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-2 p-4">
        <h1 className="text-2xl font-semibold">
          {t("title", { name: staff.name })}
        </h1>
        <p className="text-muted-foreground">{t("placeholder")}</p>
        <Link href="/patients" className={buttonVariants({ className: "self-start" })}>
          {t("goToPatients")}
        </Link>
      </main>
    </>
  );
}
