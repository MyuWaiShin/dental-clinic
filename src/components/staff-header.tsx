// The bar at the top of every signed-in page: the clinic's name (and logo),
// the menu (with the current section highlighted), and the account menu
// (who is signed in, language, sign out).
// On narrow screens the menu moves to its own row and scrolls sideways.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { NavLinks } from "@/components/nav-links";
import { AccountMenu } from "@/components/account-menu";
import { ClinicBrand } from "@/components/clinic-brand";
import type { Staff } from "@/lib/auth/staff";

export async function StaffHeader({ staff }: { staff: Staff }) {
  const t = await getTranslations("nav");
  const tRoles = await getTranslations("roles");

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b bg-background px-4 py-2.5 print:hidden">
      <Link href="/" className="shrink-0 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <ClinicBrand />
      </Link>
      <div className="order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:flex-1 md:overflow-visible md:px-0">
        <NavLinks
          label={t("menu")}
          items={[
            { href: "/", label: t("home") },
            { href: "/calendar", label: t("calendar") },
            { href: "/patients", label: t("patients") },
            { href: "/dentists", label: t("dentists") },
            { href: "/booking-types", label: t("bookingTypes") },
            ...(staff.role === "admin" ? [{ href: "/admin", label: t("admin") }] : []),
          ]}
        />
      </div>
      <div className="ml-auto">
        <AccountMenu name={staff.name} role={tRoles(staff.role)} />
      </div>
    </header>
  );
}
