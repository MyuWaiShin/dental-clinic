# Dental Clinic Reception App

A web app for a small dental clinic in Myanmar: patients, dentists and their
working hours, bookings and payments, used by the front desk.

The full plan and the progress checklist are in [PLAN.md](PLAN.md).

## Built with

- **Next.js 16** with **TypeScript**: screens and server code in one project
- **PostgreSQL** on **Neon**, through **Prisma** (`prisma/schema.prisma`)
- **Neon Auth** for staff login (admin and receptionist)
- **Tailwind CSS** and **shadcn/ui** for the interface
- **next-intl** for translations (`messages/en.json`; Burmese comes later)

## Running it on your computer

1. Install Node.js, then the packages: `npm install`
2. Get the database connection details: `neon env pull` (writes `.env.local`, which is never put in Git).
   In `.env.local`, use `sslmode=verify-full` in both database addresses.
3. Bring the database up to date: `npx prisma migrate deploy`
4. Start the app: `npm run dev`, then open http://localhost:3000

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app on your computer |
| `npm test` | Runs the automatic tests (files ending in `.test.ts`) |
| `npm run lint` | Checks the code for common mistakes |
| `npx prisma migrate status` | Shows whether the database has every change the code expects |
| `npx prisma migrate deploy` | Applies database changes that haven't been applied yet |
| `npx prisma migrate dev --name <what-changed>` | After editing `prisma/schema.prisma`: creates a new database change and applies it |

If a page shows *"The table … does not exist"* or *"The column … does not exist"*,
the database is missing a change: run `npx prisma migrate deploy`.

## Safety rules (apply everywhere)

- Every input is checked; double bookings are blocked by the database itself.
- Nothing is ever erased: "deleting" hides a record (`archived_at`) and the admin can restore it.
- Payments are never edited or deleted; mistakes are fixed with reversal entries.
- Money is stored as whole Kyat (MMK). Dates are shown as DD/MM/YYYY, in Myanmar time (Asia/Yangon).
- All on-screen text comes from the translation files.

Try database changes on a Neon test branch first: `neon checkout <name> --create`,
test, then `neon checkout production`. Test branches delete themselves after 7 days.
