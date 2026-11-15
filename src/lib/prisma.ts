// The Prisma client: how server code reads and saves clinic data.
// It reuses the shared connection pool from db.ts (the pooled Neon address).
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { pool } from "./db";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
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
}
