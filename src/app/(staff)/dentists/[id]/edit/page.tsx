// Admin only: change a dentist's name, colour, or active/inactive.
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { getDentist } from "@/lib/dentists/queries";
import { StaffHeader } from "@/components/staff-header";
import { BackLink } from "@/components/back-link";
import { updateDentistAction } from "../../actions";
import { DentistForm } from "../../dentist-form";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function EditDentistPage({ params }: PageProps<"/dentists/[id]/edit">) {
  const staff = await requireAdmin();
  const { id } = await params;
  const dentist = await getDentist(id);
  if (!dentist) notFound();
  if (dentist.archivedAt) redirect(`/dentists/${id}`);

  const t = await getTranslations("dentistForm");

  const tBack = await getTranslations("back");
  return (
    <>
      <StaffHeader staff={staff} />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <BackLink href="/dentists" label={tBack("dentists")} />
        <h1 className="text-2xl font-semibold">{t("editTitle", { name: dentist.name })}</h1>
        <DentistForm
          action={updateDentistAction.bind(null, dentist.id)}
          version={dentist.updatedAt.toISOString()}
          cancelHref={`/dentists/${dentist.id}`}
          initialValues={{ name: dentist.name, color: dentist.color, active: dentist.active ? "on" : "" }}
        />
      </main>
    </>
  );
}
