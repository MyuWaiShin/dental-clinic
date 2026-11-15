// Checks that a save still works when the Neon database has been asleep.
// Read-only: it runs "select 1" inside a transaction, nothing is written.
// Usage: npx tsx --env-file=.env.local scripts/check-cold-start.mts <maxWaitMs>
import { execSync } from "node:child_process";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const maxWait = Number(process.argv[2] ?? 10_000);
const computeId = execSync("neon postgres computes list -o json", { encoding: "utf8" });
const id = (JSON.parse(computeId) as Array<{ id: string }>)[0].id;

execSync(`neon postgres computes suspend ${id}`, { stdio: "ignore" });
console.log(`database put to sleep; transaction maxWait = ${maxWait} ms`);

const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15_000 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool), transactionOptions: { maxWait, timeout: 20_000 } });
const started = Date.now();
try {
  await prisma.$transaction(async (tx) => tx.$queryRaw`select 1`);
  console.log(`OK: transaction succeeded after ${Date.now() - started} ms`);
} catch (err) {
  console.log(`FAILED after ${Date.now() - started} ms: ${(err as Error).message.split("\n").pop()}`);
} finally {
  await prisma.$disconnect();
  await pool.end();
}
