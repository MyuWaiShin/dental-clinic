// Health check: GET /api/health/db
// Runs a tiny query on the database and reports whether it answered.
// This is a machine-readable check (JSON), not a screen the receptionist sees.
import { pool } from "@/lib/db";

export async function GET() {
  try {
    const { rows } = await pool.query<{
      now: Date;
      version: string;
      database: string;
    }>(
      "select now() as now, current_database() as database, version() as version",
    );
    const row = rows[0];
    return Response.json({
      ok: true,
      database: row.database,
      serverTime: row.now,
      postgres: row.version.split(" ").slice(0, 2).join(" "),
    });
  } catch (error) {
    // Log the details on the server only; never send them to the browser.
    console.error("Database health check failed:", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
