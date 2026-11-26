// Runs before every page loads. If nobody is signed in, it sends the browser
// to the sign-in page. (The sign-in page, /api/auth, the app icon and the
// clinic logo are always allowed.)
//
// This is the first lock only. Every page and action ALSO checks the signed-in
// user and their role on the server (see src/lib/auth/staff.ts).
import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
});

export const config = {
  // The app icon and the clinic logo are open to everyone (the sign-in page shows them).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|clinic-logo).*)"],
};
