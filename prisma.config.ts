// Settings for the Prisma command-line tool (migrations, generate).
// The app itself does NOT use this file; it connects in src/lib/prisma.ts.
import { defineConfig, env } from "prisma/config";

// Load .env.local (written by `neon env pull`) when it exists.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Not there (for example on the hosting server): use real environment vars.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Table changes must use the DIRECT connection, not the pooled one.
    url: env("DATABASE_URL_UNPOOLED"),
  },
});
