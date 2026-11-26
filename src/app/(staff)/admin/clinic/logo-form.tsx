"use client";
// The clinic's logo (admin only): see the current one, choose a picture
// (with a preview before uploading), or remove it.
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ImageUp } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import { Notice } from "@/components/notice";
import { MAX_LOGO_BYTES } from "@/lib/clinic/logo";
import { removeLogoAction, uploadLogoAction, type LogoFormState } from "./actions";

export function LogoForm({ logoVersion }: { logoVersion: string | null }) {
  const t = useTranslations("clinic");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState<LogoFormState, FormData>(uploadLogoAction, {});
  const [preview, setPreview] = useState<string | null>(null);
  const [tooBig, setTooBig] = useState(false);

  // Free the preview picture when it's replaced or the form goes away.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const shown = preview ?? (logoVersion ? `/clinic-logo?v=${logoVersion}` : null);
  const error = tooBig ? "logoTooBig" : state.error;

  return (
    <div className="flex flex-col gap-4">
      {state.saved && !preview && <Notice>{t("logoSaved")}</Notice>}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{t(`logoErrors.${error}`)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-40 items-center justify-center rounded-lg border bg-muted/30 p-2">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt={t("logoTitle")} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground">{t("logoNone")}</span>
          )}
        </div>
        <form
          action={(fd) => {
            formAction(fd);
            setPreview(null);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label className="cursor-pointer rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
            {t("logoChoose")}
            <input
              type="file"
              name="logo"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                setTooBig(!!file && file.size > MAX_LOGO_BYTES);
                setPreview(file ? URL.createObjectURL(file) : null);
              }}
            />
          </label>
          {preview && !tooBig && (
            <Button type="submit" disabled={pending}>
              <ImageUp aria-hidden />
              {pending ? tCommon("saving") : t("logoUpload")}
            </Button>
          )}
        </form>
        {logoVersion && !preview && (
          <ConfirmAction
            action={removeLogoAction}
            trigger={t("logoRemove")}
            title={t("logoRemoveTitle")}
            description={t("logoRemoveBody")}
            confirm={t("logoRemove")}
            cancel={tCommon("cancel")}
            size="sm"
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("logoHint")}</p>
    </div>
  );
}
