// Runs before every page loads. If nobody is signed in, it sends the browser
// to the sign-in page. (The sign-in page and /api/auth are always allowed.)
//
// This is the first lock only. Every page and action ALSO checks the signed-in
// user and their role on the server (see src/lib/auth/staff.ts).
import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
