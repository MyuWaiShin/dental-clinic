// The Prisma client: how server code reads and saves clinic data.
// It reuses the shared connection pool from db.ts (the pooled Neon address).
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { pool } from "./db";

// In development the client is kept between code changes (so we don't open
// a new connection on every save). But after a table or column is added or
// renamed, the kept client doesn't know about it ("Cannot read properties of
// undefined", or "column … does not exist"). So it's kept together with the
// list of tables and columns it knows, and replaced when that list changes.
const MODELS = Object.entries(Prisma)
  .filter(([name]) => name === "ModelName" || name.endsWith("ScalarFieldEnum"))
  .map(([name, fields]) => `${name}:${Object.keys(fields as object).sort().join(",")}`)
  .sort()
  .join(";");
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaModels?: string };
const kept = globalForPrisma.prismaModels === MODELS ? globalForPrisma.prisma : undefined;

export const prisma =
  kept ??
  new PrismaClient({
    adapter: new PrismaPg(pool),
    // Neon puts the database to sleep after 5 idle minutes. Waking it takes
    // about 3 seconds (measured), longer than Prisma's default 2-second wait,
    // which made the first save of the day fail. Allow time to wake up.
    transactionOptions: {
      maxWait: 10_000, // wait up to 10 s for a connection
      timeout: 20_000, // a save may take up to 20 s in total
    },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaModels = MODELS;
}
