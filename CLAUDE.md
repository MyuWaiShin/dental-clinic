# Dental Clinic Reception App

The full plan and progress checklist are in [PLAN.md](PLAN.md). Read it at the start of each session and update the Progress section as steps are completed.

## Working with the user
- The user is new to React, Next.js, TypeScript and PostgreSQL. Explain what each step does and why, in plain language.
- Build step by step, following the order in PLAN.md. Finish and check one step before moving on.

## Project rules
- Accuracy matters most: check every input, block double bookings in the database, never edit or delete payments (use reversal entries instead), "deleting" a record removes it from every screen but keeps the row in the database (soft delete with `archived_at`), so only the admin can restore it; never erase rows.
- Money is stored as whole numbers in Kyat (MMK).
- All text the user sees goes through translation files (English first, Burmese later). Don't write text directly into components.
- Dates are shown as DD/MM/YYYY; the time zone is Asia/Yangon.
