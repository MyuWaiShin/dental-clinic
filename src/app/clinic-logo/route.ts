// The clinic's logo as a picture: /clinic-logo?v=<version>. Open to everyone
// (the sign-in page shows it too); a logo isn't private. A new version gets a
// new address, so browsers can keep each version for a long time.
import { getLogo } from "@/lib/clinic/logo-store";

export async function GET(request: Request) {
  const logo = await getLogo();
  if (!logo) return new Response(null, { status: 404 });
  const versioned = new URL(request.url).searchParams.has("v");
  return new Response(Buffer.from(logo.data), {
    headers: {
      "Content-Type": logo.contentType,
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
