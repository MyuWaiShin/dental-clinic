// Admin-only area. A receptionist who types /admin is sent back home.
// The settings are listed line by line, in groups, each with a short
// description of what's behind it.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArchiveRestore,
  Building2,
  ChevronRight,
  Stethoscope,
  Tags,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { requireAdmin } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

type Row = { href: string; icon: LucideIcon; title: string; description: string };

export default async function AdminPage() {
  const staff = await requireAdmin();
  const t = await getTranslations("admin");

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: t("groupClinic"),
      rows: [
        { href: "/admin/clinic", icon: Building2, title: t("clinicDetails"), description: t("desc.clinicDetails") },
        { href: "/admin/staff", icon: UserCog, title: t("staffAccounts"), description: t("desc.staff") },
      ],
    },
    {
      title: t("groupSetup"),
      rows: [
        { href: "/dentists", icon: Stethoscope, title: t("manageDentists"), description: t("desc.dentists") },
        { href: "/booking-types", icon: Tags, title: t("manageBookingTypes"), description: t("desc.bookingTypes") },
      ],
    },
    {
      title: t("groupDeleted"),
      rows: [
        { href: "/admin/deleted-patients", icon: ArchiveRestore, title: t("deletedPatients"), description: t("desc.deletedPatients") },
        { href: "/admin/deleted-dentists", icon: ArchiveRestore, title: t("deletedDentists"), description: t("desc.deletedDentists") },
        { href: "/admin/deleted-booking-types", icon: ArchiveRestore, title: t("deletedBookingTypes"), description: t("desc.deletedBookingTypes") },
      ],
    },
  ];

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {groups.map((group) => (
          <section key={group.title} className="flex max-w-2xl flex-col gap-2">
            <h2 className="px-1 text-sm font-medium text-muted-foreground">{group.title}</h2>
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {group.rows.map(({ href, icon: Icon, title, description }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                  >
                    <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{title}</span>
                      <span className="text-sm text-muted-foreground">{description}</span>
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
