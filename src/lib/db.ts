// The one shared connection to our Neon Postgres database.
//
// A "pool" keeps a few connections open and hands them out to each request,
// so we don't pay the cost of connecting every time.
// DATABASE_URL is the *pooled* Neon address (for normal app traffic). It comes
// from .env.local, which `neon env pull` / `neon deploy` writes and Git ignores.
import "server-only";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Run `neon env pull` to create .env.local.",
  );
}

// In development, Next.js reloads this file on every change. Keeping the pool
// on globalThis stops us from opening a new pool (and new connections) each time.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

function createPool() {
  const p = new Pool({
    connectionString,
    max: 5,
    // A sleeping Neon database needs ~3 s to wake; allow up to 15 s to connect.
    connectionTimeoutMillis: 15_000,
    // Close connections unused for 60 s. Neon drops idle connections when the
    // database sleeps, so we'd rather open a fresh one than reuse a dead one.
    idleTimeoutMillis: 60_000,
  });
  // A connection that drops while idle must not crash the whole app.
  p.on("error", (err) => console.error("Idle database connection closed:", err.message));
  return p;
}

export const pool = globalForDb.pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgPool = pool;
}
