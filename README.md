# Dental Clinic Reception App

A web app for a small dental clinic in Myanmar: patients, dentists and their
working hours, bookings and payments, used by the front desk.

The full plan and the progress checklist are in [PLAN.md](PLAN.md).

## What it does so far

| Area | What staff can do |
|---|---|
| **Today** (home page) | Today's appointments per dentist with one-click check-in, late patients highlighted, medical alerts and unpaid balances flagged, finished visits without an invoice flagged (pages opened from here lead back with "← Today"); the **daily summary** of money received by method (printable, any day) |
| **Calendar** | **Today**: today's appointments, one column per working dentist. **Book appointment**: a week of dentists' hours with how many are booked; open any day to book or view. Book an existing or a new patient on one page; the app suggests a free dentist who does the treatment; **Find next available slot**; drag an appointment to move it. Double bookings are refused by the database |
| **Appointments** | Visit progress (Arrived → In treatment → Completed, with who and when), reschedule, no-show, cancel with a reason, full history |
| **Patients** | Search, sort (incl. last visit / next appointment), medical alerts, duplicate warning, visit history, **Booked this week** with call links |
| **Dentists** | Week view of working hours, weekly hours with start and end dates, leave and extra shifts, warnings when appointments are affected |
| **Booking types** | Length, fixed price or price range, colour, which dentists can do it; price history |
| **Invoices and payments** | One invoice per visit (items from booking types, X-ray, medication or typed in; discount by amount or %); payments by cash, KBZPay, WavePay, AYA Pay, CB Pay, card, bank transfer or other, in full or in part; reversals with a reason (payments are never changed or deleted); printable receipts; each patient's balance and an **Outstanding balances** list |
| **Admin** | Settings listed line by line: clinic details for receipts (name, address, phone, opening hours, message); **staff accounts** (add staff, change role, set a new password, deactivate / reactivate); restore deleted patients, dentists and booking types |

Every screen is available in **English and Burmese** (switch at the top; each browser remembers its choice).

Each clinic sets its own name, logo, details and staff under **Admin**; nothing clinic-specific is in the code.

Before going online, the whole app is checked by hand with the test plan in [TESTING.md](TESTING.md).

Still to come (see PLAN.md): going online with backups (Step 9).

## Built with

- **Next.js 16** with **TypeScript**: screens and server code in one project
- **PostgreSQL** on **Neon**, through **Prisma** (`prisma/schema.prisma`)
- **Neon Auth** for staff login (admin and receptionist)
- **Tailwind CSS** and **shadcn/ui** for the interface
- **next-intl** for translations (`messages/en.json` and `messages/my.json`)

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
the database is missing a change: run `npx prisma migrate deploy`. If it shows
*"Cannot read properties of undefined"* right after a database change, restart
`npm run dev`.

## Safety rules (apply everywhere)

- Every input is checked; double bookings are blocked by the database itself.
- Nothing is ever erased: "deleting" hides a record (`archived_at`) and the admin can restore it.
- Payments are never edited or deleted; mistakes are fixed with reversal entries. An invoice is never paid more than its total, and its total always equals its items minus the discount (both checked by the database).
- Money is stored as whole Kyat (MMK). Dates are shown as DD/MM/YYYY, in Myanmar time (Asia/Yangon),
  whatever time zone the computer is in (Myanmar is always UTC+06:30).
- Appointments are never deleted: they are cancelled (with a reason) or marked no-show.
- All on-screen text comes from the translation files. When adding text, add it to **both** `messages/en.json` and `messages/my.json` (`npm test` fails if Burmese is missing one).

Try database changes on a Neon test branch first: `neon checkout <name> --create`,
test, then `neon checkout production`. Test branches delete themselves after 7 days.
