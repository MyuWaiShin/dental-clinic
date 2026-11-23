"use server";
// Changing the language: saves the choice in this browser's cookie. Setting a
// cookie in a server action makes Next.js show the current page again, now
// in the new language, without leaving it.
import { cookies } from "next/headers";
import { isLocale, localeCookie } from "@/i18n/locales";

export async function setLocaleAction(locale: string): Promise<void> {
  if (!isLocale(locale)) return; // only the languages we have
  (await cookies()).set(localeCookie, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
  });
}
