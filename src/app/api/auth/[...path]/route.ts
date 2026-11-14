// Passes login requests from the browser on to Neon Auth, on our own address,
// so the login cookie belongs to our app.
import { auth } from "@/lib/auth/server";

export const { GET, POST, PUT, DELETE, PATCH } = auth.handler();
