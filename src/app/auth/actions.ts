"use server";
// Server actions: these run on the server when a form is submitted.

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";

export type SignInError =
  | "emailRequired"
  | "emailInvalid"
  | "passwordRequired"
  | "invalidCredentials"
  | "tooManyAttempts"
  | "serverError";

export type SignInState = {
  error?: SignInError;
  // We send the email back so the form keeps it after an error.
  // We never send the password back.
  email?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  // 1. Check the input before contacting the login service.
  if (!email) return { error: "emailRequired", email };
  if (!EMAIL_PATTERN.test(email)) return { error: "emailInvalid", email };
  if (!password) return { error: "passwordRequired", email };

  // 2. Ask Neon Auth. On success it sets the login cookie.
  let result;
  try {
    result = await auth.signIn.email({ email, password });
  } catch (err) {
    console.error("Sign-in request failed:", err);
    return { error: "serverError", email };
  }

  if (result.error) {
    const { status } = result.error;
    if (status === 401 || status === 400 || status === 403) {
      // Same message for "no such account" and "wrong password", so nobody
      // can use this form to find out which emails have accounts.
      return { error: "invalidCredentials", email };
    }
    if (status === 429) return { error: "tooManyAttempts", email };
    console.error("Sign-in error:", result.error);
    return { error: "serverError", email };
  }

  // 3. Signed in: go to the home page. (redirect must be outside try/catch.)
  redirect("/");
}

export async function signOutAction(): Promise<void> {
  try {
    await auth.signOut();
  } catch (err) {
    console.error("Sign-out request failed:", err);
  }
  redirect("/auth/sign-in");
}
