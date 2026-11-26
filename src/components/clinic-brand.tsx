// The clinic's logo (if there is one) and name: top bar and sign-in page.
// Each clinic sets these under Admin → Clinic details, so nothing about a
// particular clinic is written into the code.
import { getClinicSettings } from "@/lib/clinic/settings";
import { getLogoVersion } from "@/lib/clinic/logo-store";
import { cn } from "@/lib/utils";

export async function ClinicBrand({ size = "sm" }: { size?: "sm" | "lg" }) {
  const [clinic, logoVersion] = await Promise.all([getClinicSettings(), getLogoVersion()]);
  return (
    <span className={cn("flex items-center", size === "lg" ? "flex-col gap-3" : "gap-2.5")}>
      {logoVersion && (
        // A plain <img>: the logo comes from our own address and is already small.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/clinic-logo?v=${logoVersion}`}
          alt=""
          className={cn("object-contain", size === "lg" ? "max-h-16 max-w-48" : "max-h-8 max-w-24")}
        />
      )}
      <span className={cn("font-semibold tracking-tight", size === "lg" ? "text-xl" : "text-base")}>{clinic.name}</span>
    </span>
  );
}
