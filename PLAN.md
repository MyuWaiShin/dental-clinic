# Dental Clinic Reception App: Plan

A web app (possibly a desktop app later) for a small dental clinic in Myanmar.
It is used by one receptionist to manage patients, bookings, dentist schedules and payments.
**Goals: fast to use at the front desk, and hard to make mistakes with.**

---

## 1. Decisions made

| Topic | Decision |
|---|---|
| Users | One receptionist login, plus an admin login (for prices, booking types, dentists) |
| Language | English and Burmese. English is built first, with Burmese added after (text is kept separate from code from day one) |
| Dentists | Several dentists, each working on different days. Every appointment is assigned to a dentist, automatically where possible |
| Payments | Recorded only (cash, card, KBZPay, WavePay and others). No online payment processing |
| Hosting | Cloud |
| Currency | Myanmar Kyat (MMK), stored as whole numbers, so there is no rounding |
| Dates and phone | DD/MM/YYYY; Myanmar phone numbers (09… / +959…) checked when entered |

## 2. Tech stack (kept simple: one project, one language)

- **Next.js** with **TypeScript**: the screens and the server code together in one project
- **PostgreSQL** database, hosted online (Neon or Supabase, both have free tiers)
- **Prisma**: a readable file that describes all the data, used to talk to the database
- **Tailwind CSS + shadcn/ui**: clean, ready-made interface components
- **next-intl**: English and Burmese translations
- Later, if wanted: the desktop app (an installable web app or Tauri)

## 3. Features (MVP)

### Patients
- Name (Burmese text supported), date of birth, gender, phone, address, emergency contact
- **Medical alerts** (allergies, conditions, medications), shown prominently at booking and check-in
- Notes, visit history, outstanding balance
- **Duplicate warning** when a new patient matches an existing one (same phone, or same name and date of birth)
- Fast search by name or phone

### Dentists and their shifts
- List of dentists: name, colour on the calendar, active or inactive
- **Weekly schedule** for each dentist (e.g. Dr. A: Mon/Wed/Fri 9:00–17:00, Dr. B: Tue/Thu/Sat 10:00–18:00)
- **Exceptions**: leave or days off, and extra one-off shifts
- Shifts are **shown on the calendar** as shaded working hours, so the receptionist can see straight away who is working when

### Booking types
- Name (e.g. Checkup, Scaling, Filling, Extraction, Root Canal), default length, default price, colour
- Optional: which dentists can do this treatment

### Calendar and booking
- Day and week views, **one column per dentist working that day**
- **Automatic dentist assignment.** The receptionist picks the patient, booking type and time, and the app suggests a dentist who:
  1. is working at that time (based on shifts)
  2. is free for the whole length of the appointment
  3. can do that treatment
  4. is preferably the patient's usual dentist, or otherwise the one with fewer bookings that day
  The receptionist can always change the suggestion
- **"Find next available slot"** button for a given booking type and dentist (optional)
- **Double booking is blocked by the database itself**, not only by the screen
- Warning when booking outside a dentist's shift
- Status flow: Booked → Arrived → In treatment → Completed, or No-show / Cancelled (a reason is required)
- Drag and drop to reschedule (the same checks apply)

### Invoices and payments
- One invoice per visit, made of line items (treatments, with prices filled in from booking types and editable)
- Discounts, part payments, several payment methods
- **Payments are never edited or deleted.** Mistakes are fixed with a reversal entry, so totals always add up
- Printable receipt
- Outstanding balance for each patient, plus a list of everyone who owes money

### Today screen (the receptionist's home page)
- Today's appointments for each dentist, with one-click check-in
- Late arrivals and no-shows highlighted
- Medical alerts and unpaid balances flagged
- **Daily summary**: money received today by payment method, for closing up at the end of the day

### Safety and accuracy (applies to everything)
- Every form checked before saving, with clear error messages
- Confirmation before cancelling or removing anything
- Deleting a record removes it from every screen, but it is kept in the database so the admin can restore it ("Deleted patients")
- **Audit log**: who changed what, and when
- Daily database backups

## 4. Later (after the MVP)
- SMS or Viber appointment reminders
- Reports: income per month, per dentist, per treatment; no-show rate
- Tooth chart and treatment records
- Online booking for patients
- Desktop app

## 5. Build steps

| Step | What we build |
|---|---|
| 0 | Install Node.js; create the Next.js project; connect the online database; set up Git |
| 1 | Login (receptionist and admin) |
| 2 | Patients: list, search, add/edit, duplicate warning, medical alerts |
| 3 | Dentists, weekly shifts and leave |
| 4 | Booking types |
| 5 | Calendar showing shifts, booking, double-booking protection, automatic dentist assignment |
| 6 | Invoices and payments, receipts, balances |
| 7 | Today screen and the daily summary |
| 8 | Burmese translation |
| 9 | Put it online, backups, final testing |

## 6. Progress
- [x] Step 0: setup
  - [x] Node.js installed (v26.13.0 LTS)
  - [x] Next.js project created (Next.js 16, TypeScript, Tailwind, `src/` folder)
  - [x] App runs on the computer (`npm run dev` → http://localhost:3000)
  - [x] Git set up
  - [x] Online database (Neon) connected: project `dental-clinic` (royal-brook-87089451), branch `production`, PostgreSQL 18. Connection details live in `.env.local` (not in Git; refresh with `neon env pull`). Driver: `pg` (node-postgres), shared pool in `src/lib/db.ts`. Check it any time at `/api/health/db`.
- [x] Step 1: login (receptionist and admin)
  - [x] Neon Auth (managed Better Auth) switched on in `neon.ts`; passwords and sessions are stored by Neon in the `neon_auth` schema
  - [x] Sign-in page (`/auth/sign-in`) with checked inputs and clear error messages; sign-out button
  - [x] Every page locked by `src/proxy.ts`; every page also checks the user and role on the server (`src/lib/auth/staff.ts`)
  - [x] Roles: `admin` (Admin page) and `receptionist`. Any other role, including the default `user`, gets "No access"
  - [x] Public sign-up switched OFF in Neon Auth (tested: refused directly and through the app)
  - [x] Translations set up with next-intl (`messages/en.json`); shadcn/ui components added
  - [x] Accounts: Myu (admin), Marcel (receptionist)
  - [x] Tested in a real browser (Edge): sign-in, wrong password, roles, admin page blocked for receptionist, no-role account, reload, sign-out
  - Notes:
    - Staff are now added and managed in the app: **Admin → Staff accounts** (see below). The old way (`npm run create-staff` with sign-up switched on briefly) still works but isn't needed
    - A role change can take up to 5 minutes to reach someone who is already signed in (the login is cached in their cookie). Signing them out and in again applies it at once.
    - The cookie secret `NEON_AUTH_COOKIE_SECRET` is in `.env.local` only. When the app goes online (Step 9) it must be set there too.
- [x] Step 2: patients
  - [x] Prisma 7.10.1 added (`prisma/schema.prisma`, `prisma.config.ts`), connected through `pg` with `@prisma/adapter-pg`. Migrations use the direct connection (`DATABASE_URL_UNPOOLED`)
  - [x] Tables: `patients`, `medical_alerts`, `audit_log` (migration `20261114193852_patients_and_audit`)
  - [x] Database rules: name not blank; phones stored as `09` + 7–9 digits; patients and alerts can't be deleted; audit log can't be changed, deleted or emptied (all tested)
  - [x] Patient list with search by name (Burmese works), phone (09… or +959…), or number (P-12); deleted patients never appear
  - [x] Add / edit form: every field checked with clear messages; DD/MM/YYYY dates (impossible and future dates refused); phones normalised to 09…
  - [x] Duplicate warning (same phone, or same name and date of birth); must tick "different person" to save anyway
  - [x] Medical alerts (allergy / condition / medication / other) shown first, each marked in orange (changed from red after Step 4, see below); removing one asks for confirmation and keeps it in history
  - [x] Delete patient (any staff, with a confirmation pop-up): removed from every screen, but kept in the database. Only the admin can see and restore deleted patients (Admin → Deleted patients)
  - [x] Audit log written in the same transaction as every change; history shown on the patient page
  - [x] Two people editing the same patient: the second is warned instead of overwriting
  - [x] Tested on a Neon test branch `e2e-step2` (43 browser checks, all passed); production data untouched
  - Notes:
    - After changing `prisma/schema.prisma`: `npx prisma migrate dev --name <what-changed>` (creates and applies a migration), then commit the new folder in `prisma/migrations`.
    - Test on a branch first: `neon checkout <name> --create`, test, then `neon checkout production` to switch back. New branches delete themselves after 7 days (`neon.ts`).
    - `npm install` runs `prisma generate` automatically (the generated code in `src/generated/` is not in Git).
    - Neon sleeps after 5 idle minutes and takes ~3–5 s to wake. Prisma now waits up to 10 s for a connection (`src/lib/prisma.ts`), so the first save of the day no longer fails. Re-check any time with `npx tsx --env-file=.env.local scripts/check-cold-start.mts 10000` (read-only).
- [x] Step 3: dentists, weekly shifts and leave
  - [x] Dentist list (`/dentists`) with name, calendar colour (fixed list of 10; no red, which means "medical alert"), active / inactive
  - [x] Admin only: add / edit dentists and weekly hours. Any staff: record leave and extra shifts (the front desk is usually first to hear "Dr. A is ill today")
  - [x] Weekly hours: the same times on several days in one go (e.g. Mon/Wed/Fri 09:00–17:00); a lunch break = two blocks. Times are chosen from a list (every 15 min, 06:00–22:00), so they can't be mistyped
  - [x] Leave: one day, several days, or part of one day. Extra shifts: one date with times. Leave always wins over an extra shift
  - [x] A 14-day view on each dentist's page (the one-day "Who is working" box was replaced by the calendar below)
  - [x] Dentists page in two tabs: **Calendar** (default; a week Mon–Sun, each dentist's hours as a block in their colour, leave taken out and named under the day, "Everyone" or one dentist only, previous / this / next week, go to date) and **All dentists** (the list). Replaces the one-day "Who is working" box (`getWeekRoster` in `queries.ts`, calendar in `dentists/week-calendar.tsx`)
  - [x] Calendar controls in one panel with three labelled rows: **Go to** (Month / Year / Week dropdowns that jump straight there, plus a DD/MM/YYYY box), **Week** (Previous / This / Next week), **Dentist** (Everyone or one dentist). Dropdowns in `dentists/week-picker.tsx`
  - [x] Weekly hours have a first day ("Starting", empty = today) and an end: no end date, 1 or 2 weeks, 1, 2, 3 or 6 months, 1 year, or a chosen date. The form shows the resulting last day before saving. After the last day the hours leave the calendar, the list and the dentist page (they stay in the database and history). Migration `20261115175536_shift_valid_dates`; hours entered before it start on the day they were added, with no end
  - [x] Database: last day can't be before the first; the no-overlap rule now also compares dates (e.g. "Mon 09–17 until 31/12" and "Mon 10–18 from 01/01" can both exist). Tested on branch `e2e-shift-dates` (7 rule checks + calendar query); 36 automatic tests
  - [x] Migration `20261115175536_shift_valid_dates` applied to production (all 11 existing rows got a first day)
  - [x] Connection uses `sslmode=verify-full` in `.env.local` (same security as before; stops the pg "SECURITY WARNING" in the console)
  - [x] The rules are worked out in one place, `src/lib/dentists/schedule.ts` (`workingIntervals`, `isWorkingDuring`); the calendar and automatic dentist choice in Step 5 will use the same code
  - [x] Database rules: no overlapping weekly hours or extra shifts for the same dentist, no two dentists with the same name, times within the day, nothing can be deleted (removed hours / leave keep their row with `archived_at`)
  - [x] Delete dentist (admin, asks first) and restore from Admin → Deleted dentists; restore is refused if another dentist now has the same name
  - [x] History on each dentist page (who added / removed which hours or leave)
  - [x] Tested: 27 automatic tests (`npm test`), 12 database rule checks, 35 browser checks on test branch `e2e-step3`; all passed
  - Notes:
    - `npm test` runs the automatic tests (files ending in `.test.ts`).
    - Changing a dentist's hours = remove the old block and add a new one, so history is kept.
    - For Step 5: removing hours, adding leave or making a dentist inactive should warn if they already have appointments in that time.
    - **A new migration must be applied before the new code works.** If a page shows "The table / column … does not exist", run `npx prisma migrate status`, then `npx prisma migrate deploy`. (This is what broke the Dentists page twice in Step 3.)
    - `neon checkout <branch>` rewrites `.env.local` with `sslmode=require`. After switching branches, change it back to `sslmode=verify-full` (or switch with `--no-env-pull` and keep a copy of `.env.local`).
    - Weekly hours can't start in the past (that would change what the calendar showed on days that already happened). To change hours from a date: give the old hours an end date by removing them and adding them again with "Until", then add the new hours "Starting" the next day.
    - Tested after the additions: 36 automatic tests, 7 database rule checks and the week query on branch `e2e-shift-dates`. The new calendar controls and the "Until" form have not had a full browser test run yet.
- [x] Step 4: booking types
  - [x] Table `booking_types`: name, usual length, usual price (whole Kyat), calendar colour, active / inactive, and "who can do it" (any dentist, or only the ticked ones, stored in `booking_type_dentists`). Migration `20261117200900_booking_types`
  - [x] Booking types page (`/booking-types`, in the top menu): every staff member can see the list and prices; only the admin can add, edit or delete
  - [x] Length is chosen from a list (10 min … 4 h), so it can't be mistyped. Price accepts "25000" or "25,000"; decimals, minus signs and letters are refused; 0 is allowed (free visit); maximum 100,000,000 (`src/lib/money.ts`)
  - [x] "Only some dentists": at least one must be ticked; the list warns "No active dentist can do this" if all ticked dentists are inactive
  - [x] Delete (admin, asks first) and restore from Admin → Deleted booking types; restore is refused if another type now has the same name
  - [x] History on the edit page, including every price change ("price: 20,000 MMK → 25,000 MMK", who and when)
  - [x] Database rules: no two types with the same name (ignoring case and spaces), name not blank, length 5–480 min in steps of 5, price 0–100,000,000, colour format, the same dentist linked at most once, rows can't be deleted
  - [x] Tested: 47 automatic tests (`npm test`), 14 database rule checks on test branch `e2e-step4`
  - [x] Migration `20261117200900_booking_types` applied to production
  - [x] Checked in the browser by the user: booking types page and form look right
  - [x] Price ranges: each type has a fixed price, or a range ("From" and an optional "To"), e.g. Braces 1,500,000 – 4,000,000 MMK, Invisalign From 3,000,000 MMK. Existing prices became fixed prices. Migration `20261117210000_booking_type_price_ranges` (renames `price` to `price_min`, adds `price_kind` and `price_max`); database refuses a "To" not above "From" and a fixed price with a "To". Tested on `e2e-step4` (7 checks), applied to production; 52 automatic tests
  - Notes:
    - The "Are you sure?" pop-up (`src/components/confirm-action.tsx`) was changed: the opening button can no longer submit anything, and Confirm runs the action itself (disabled while it runs). This followed a report that deleting a dentist happened without the pop-up. The user re-checked dentist delete afterwards: the pop-up appears.
    - For Step 5: a booking copies the type's length and price when it is made (for a price range, the receptionist enters the actual price, within the range), so later price changes never change past bookings or invoices. Use only active, not-deleted types; if `restricted`, offer only the linked dentists that are active.
    - After a migration that adds or renames a table or column, the running app now replaces its kept database client by itself (`src/lib/prisma.ts` compares the list of tables and columns). If "Cannot read properties of undefined (reading 'findMany')" ever appears anyway, restart the dev server (Ctrl+C, then `npm run dev`).
- [x] Changes after Step 4 (from the user's feedback)
  - [x] Patient list: **Sort** (Recently changed first, Newest registered first, Oldest registered first, Name A–Z), **"Only patients with medical alerts"**, new **Registered** and **Last changed** columns, and **"✕ Show all patients"** after a search or filter. Choices are in the web address (`?q=…&sort=…&alerts=1`); search results follow the Sort choice (before, searches were always A–Z) (`src/lib/patients/sort.ts`, `patients/list-options.tsx`)
  - [x] **"← All …" back link** at the top of every patient, dentist and booking type page (view, new, edit), from one shared component `src/components/back-link.tsx`
  - [x] **Medical alerts are orange** for every kind (allergy, condition, medication, other). Only each alert line is coloured (orange stripe and light tint); the box around them is plain. The alert's Remove button is no longer red (still asks first). Colours in one place: `src/lib/patients/alert-style.ts`
  - [x] **Top menu shows where you are**: the current section (also on its sub-pages, e.g. a dentist's page highlights Dentists) has a soft grey background (`src/components/nav-links.tsx`)
  - [x] **Outline link-buttons show their border** (Admin buttons, Edit, Cancel, Previous / Next week…): `buttonVariants` in `src/components/ui/button.tsx` now merges classes, so the outline's grey border wins over the base "border-transparent"
  - Notes:
    - A "Save changes / Discard changes" window before leaving an unsaved form was tried and **removed at the user's request**: it appeared on ordinary clicks. If it is tried again, it needs testing in a real browser first, and the browser's own Back button can't be covered cleanly.
    - Orange vs medical alerts: decided in Step 5 (orange removed from the dentist colours).
    - "Last visit" and "Next appointment" sorting: done in Step 5.
- [x] Step 5: calendar and booking (built in three parts: 5a, 5b, 5c)
  - [x] **5a: booking and the day view**
    - [x] **Calendar** in the top menu (`/calendar`): one day (today by default; previous / today / next, go to date), a column per dentist working that day (plus any dentist with appointments that day). Working hours white, the rest light grey; click any 15-minute spot to book that dentist then; appointments as blocks (time, patient, booking type, ⚠ if medical alerts, status; dashed border if booked outside working hours)
    - [x] **New appointment** (`/calendar/new`, any staff): pick the patient (search by name / phone / number; their medical alerts appear at once), booking type (length and price shown), date and start time (every 15 min, 06:00–21:45). The dentist list shows every active dentist as Available / Not working then / Already booked / Doesn't do this treatment; the suggested one is chosen automatically (the patient's usual dentist if available, else the fewest bookings that day). Busy and not-allowed dentists can't be chosen; "not working then" needs ticking "Book anyway". Can be opened filled in from a calendar spot or from a patient's page (**Book appointment** button)
    - [x] The save checks everything again on the server with fresh data. Rules in one place: `src/lib/appointments/availability.ts` (tested)
    - [x] Table `appointments` (migration `20261117233454_appointments`): copies the booking type's length and price when booked, so later changes never change it. Database rules: **no overlapping appointments for the same dentist, or the same patient** (cancelled and no-show don't count; back-to-back is fine), end = start + length, starts on 15-minute steps, a cancelled appointment needs a reason, rows can't be deleted
    - [x] Appointment page (`/calendar/appointments/[id]`): patient (with alerts), when, length, dentist, booking type, price, status, notes
    - [x] Times: Myanmar is always UTC+06:30, so a clinic date and time map to one exact moment (`clinicMoment` / `clinicDateAndMinute` in `src/lib/dates.ts`, tested)
    - [x] Tested: 66 automatic tests; on test branch `e2e-step4`: 11 database rule checks, "which rule refused" detection through Prisma, day columns and suggestions; applied to production
    - Decisions (can be changed): start times every 15 min; for a price range the actual amount is set at payment (Step 6); dentist colours unchanged (the booking type colour is the stripe on an appointment, alerts are a separate ⚠)
  - [x] **Changes after 5a (from the user's feedback)**
    - [x] **Dates fill in their own "/"**: typing `11112002` gives `11/11/2002` (typing "/" yourself still works; "-" and "." become "/"). One shared box for every date in the app: `src/components/date-input.tsx`, rule in `src/lib/date-typing.ts` (tested)
    - [x] **New patient form includes medical alerts** (one row per alert, "+ Add another medical alert", empty rows ignored, half-filled rows refused). Saved together with the patient (`src/lib/patients/create.ts`, shared with booking)
    - [x] **The patient's page is view-only**: alerts and details are shown, not changed there. After adding or editing, it opens to check the result ("✓ Patient added / Changes saved. Check the details, then press Done") and **Done** goes back to the patients list
    - [x] **Edit patient also handles medical alerts**: current alerts can be removed (crossed out with Undo until Save; kept in the history) and new ones added, saved together with the details (`removeAlerts` / `addAlerts` in `src/lib/patients/create.ts`). The old add/remove-alert buttons on the patient's page were removed
    - [x] **Booking form: "Existing patient" or "New patient"**. Existing: the patient list appears at once (A–Z, first 50, scrollable; typing narrows it). New: name, phone, date of birth, gender and medical alerts right in the booking form; possible duplicates are shown with "Use this patient". One press of Book appointment saves the new patient, their alerts and the appointment in one transaction: if the booking is refused, the patient isn't saved either (tested on `e2e-step4`)
    - [x] **Clicking a calendar spot always fills in its time and dentist** (the form used to keep the choices from the previous time it was opened; it now starts fresh for each spot)
    - [x] **Day view: non-working time is a plain darker grey** (stripes were tried and found distracting), and each dentist's header shows their hours (e.g. "14:00–19:00")
  - [x] **5b: status and changes**
    - [x] Appointment page, in two boxes (redesigned after the user found the first version confusing):
      - **Visit progress**: Booked → Arrived → In treatment → Completed as a progress line, each stage reached showing when it was recorded and by whom (from the history); one button for the next stage (**Mark as arrived**, **Start treatment**, **Finish treatment**) and a small **↩ Undo last step**. Future appointments: "Check-in opens on the day of the appointment". A no-show or cancelled appointment says so plainly, with **↩ Undo no-show** where possible
      - **Change or cancel** (while Booked or Arrived): **Reschedule**, **Mark as no-show** (asks first), **Cancel appointment** (asks for the reason). All three are always shown; ones that can't be used right now are greyed out with the reason (e.g. "the patient has arrived: undo the last step first")
      - Rules in `src/lib/appointments/status.ts` (tested): forward steps only on the day or after; reschedule only while Booked; cancel only before treatment
    - [x] **Cancel appointment** with a required reason (Booked or Arrived only); the row is kept as Cancelled and its time is free again
    - [x] **Edit / reschedule** (Booked only): date, time, dentist, booking type, notes, with the same checks as booking (the appointment itself isn't "busy"). Same type keeps its booked length and price; a new type brings its own. The patient can't be changed (cancel and book again). Uses the booking form in edit mode
    - [x] Every change checks nobody else changed the appointment meanwhile; undoing a no-show is refused if the time was booked since (database rule; tested on `e2e-step4`)
    - [x] History on the appointment page (booked, status changes with cancel reason, what was changed)
    - [x] **Patient page: Appointments** ("Coming up", then "Past and cancelled"), each linking to the appointment
    - [x] Dentist side: adding **leave** over appointments lists them and needs "Add the leave anyway"; making a dentist **inactive** with upcoming appointments needs confirming; the confirm windows for **removing weekly hours** and **deleting a dentist** say how many upcoming appointments are affected. Appointments are never moved automatically
    - [x] Day view: an appointment currently outside its dentist's hours (e.g. leave added later) has a dashed border; non-working time is a plain grey halfway between white and the line colour
    - [x] Tested: 82 automatic tests; no database change was needed for 5b
  - [x] **Patients page: "Booked this week" tab** (`?view=week`, `&week=next` for next week): appointments still to come (Booked / Arrived / In treatment) from today to Sunday, or next Monday to Sunday, grouped by day, with time, patient (link), phone as a call link (`tel:+959…`), booking type, dentist, ⚠ for medical alerts and status (`patients/booked-week.tsx`)
  - [x] **Calendar in two tabs**: **Today** (`/calendar`, today's day view with every dentist working today) and **Book appointment** (`/calendar?tab=book`): the same week view and controls as the Dentists page (Go to month / year / week or a date, Previous / This / Next week, one dentist), each block also showing how many are booked; click a day's heading or block to open that day (`&day=DD-MM-YYYY`) with Back to the week, Previous / Next day, and the day view to book or open appointments. The week view and its controls are one shared piece (`dentists/week-panel.tsx`) used by both pages. After booking, and from the back links, today goes to Today and other days to that day under Book appointment (`src/lib/appointments/links.ts`)
  - [x] **5c: "Find next available slot", drag and drop** (the week view is the Book appointment tab)
    - [x] **Find next available slot** on the booking and Edit forms: the 5 earliest free times for the chosen booking type, up to 60 days ahead from the date in the form (times already passed today are skipped), for any dentist or one chosen; a time counts only when the dentist is working the whole time, is free, can do the treatment, and the patient has nothing else then. Click one to fill in date, time and dentist. Rules: `findSlots` in `src/lib/appointments/availability.ts` (tested); one query for the whole range (`getRosterBetween`)
    - [x] **Drag and drop** on the day view: drag a Booked appointment (today or later) to another time or dentist; same checks as Edit / reschedule (one shared `reschedule` in `calendar/actions.ts`); outside working hours asks "Move anyway?"; refused moves say why. Mouse only (use Edit / reschedule on touch screens) (`calendar/day-dnd.tsx`)
  - [x] **Patient list: "Last visit" and "Next appointment"** as Sort choices and columns. Last visit = the latest appointment the patient came to (Arrived, In treatment or Completed); next appointment = the soonest one still on, from now. Patients without one come last, A–Z
  - [x] **Orange is no longer a dentist colour** (medical alerts are orange). Booking types can still use all 10 colours (`CALENDAR_COLORS` vs `DENTIST_COLORS` in `src/lib/dentists/colors.ts`; no dentist was using orange)
  - Notes:
    - Tested: 92 automatic tests; database rules and the tricky cases (double bookings, cancel freeing time, undoing a no-show, two people changing the same appointment, a new patient never half-saved) on test branch `e2e-step4`; slot search and lists checked read-only on real data. 5a and 5b were checked in the browser by the user; the latest appointment page (greyed-out options with reasons), "Find next available slot", drag and drop and visit sorting still need a full browser check
    - For Step 6: an appointment keeps the price it was booked with (`priceKind`, `priceMin`, `priceMax`); for a price range the actual amount is entered on the invoice. Completed appointments are the ones to invoice
- [x] Step 6: invoices and payments (built in three parts: 6a, 6b, 6c)
  - Decisions (by the user): invoices are made with a **Create invoice** button; items and prices **can be changed after payments**, with every change in the history (the total can never go below what's been paid: enforced in 6b); **one discount per invoice** (amount or %), with an optional reason (made optional later at the user's request); **any staff** can reverse a payment, with a reason
  - [x] **6a: invoices**
    - [x] Appointment page: **Invoice** box: "Create invoice" once the patient has arrived; then the invoice number, total and "Open invoice"
    - [x] New invoice (\`/invoices/new?appointment=…\`): the treatment is the first line (fixed price filled in; a range price must be typed, with the usual range shown; a price outside it needs "I've checked it"); "+ Add item" from a booking type (name and price filled in) or typed in; quantity; one discount (amount or %) with an optional reason; live subtotal / discount / total
    - [x] Invoice page (\`/invoices/[id]\`): patient, visit, lines, discount, total, **Edit items**, history (items, discount and total before → after, who and when)
    - [x] Rules: \`src/lib/invoices/totals.ts\` and \`validation.ts\` (tested; % discounts round to the nearest Kyat). Invoice numbers INV-000001…
    - [x] Tables \`invoices\` and \`invoice_items\` (migration \`20261120152720_invoices\`). Database rules: one invoice per appointment; line amount = quantity × price; total = subtotal − discount; discount ≤ subtotal (the reason was required at first; made optional in migration `20261121194724_discount_reason_optional`); **the subtotal must always equal the sum of the lines** (checked when each save finishes, so a half-done change can't be saved); nothing can be deleted (removed lines are kept, archived)
    - [x] Tested: 99 automatic tests; 13 database rule checks and create / edit / refused saves through Prisma on test branch \`e2e-step6\`; applied to production
  - [x] **6b: payments**
    - [x] Invoice page: **Payments** box with Total / Paid / Still to pay and a status (Unpaid / Part paid / Paid); every payment with its receipt number (R-000001…), time, method, amount, who took it and a note; **Record payment** (the amount starts as what's still owed; methods: Cash, KBZPay, WavePay, AYA Pay, CB Pay, Card, Bank transfer, Other)
    - [x] **Reverse** (any staff, reason required): adds a matching minus entry; the payment stays, crossed through, with who reversed it, when and why
    - [x] The appointment's Invoice box shows the status (and what's still to pay)
    - [x] Editing an invoice below what's been paid is refused with a clear message
    - [x] Table `payments` (migration `20261121185105_payments`). Database rules: **payments can't be changed or deleted**; a payment is > 0; a reversal cancels exactly one payment on the same invoice (same amount and method), once, with a reason; the payment's patient is the invoice's; **what's paid is never more than the invoice total** (checked when each save finishes: covers two people paying at once, and editing the total down)
    - [x] Rules: `src/lib/payments/payments.ts` (tested)
    - [x] Tested: 103 automatic tests; 15 database rule checks, simultaneous payments and double reversal through Prisma on `e2e-step6`; applied to production
  - [x] **6c: receipts and balances**
    - [x] **Printable receipt** for each payment (`/receipts/[id]`, "Receipt" link on each payment): clinic name, receipt number, date, patient, invoice and visit, items, discount, total, this payment and method, **paid so far and remaining as of this receipt** (so a reprint shows the same figures), who received it; a clear REVERSED notice if reversed later; reversals print as "Reversal". **Print** button; the menu and buttons don't print
    - [x] **Patient page: Invoices** card: each invoice with total, paid, status and what's remaining, and the patient's total remaining
    - [x] **Patients page: "Outstanding balances"** tab: everyone with something remaining, largest first, with a call link, number of unpaid invoices and the oldest unpaid date, and the overall total
  - [x] Also after 6b: "+ Add item" offers **X-ray** and **Medication** (name filled in, price typed) under "Other items"; "Still to pay" renamed **Remaining**
  - Notes:
    - [x] **Admin → Clinic details** (admin only): clinic name (required), address, phone (any format, landlines too), opening hours, receipt message; shown on every receipt straight away; history of changes. Table `clinic_settings` with exactly one row (migration `20261121192227_clinic_settings`; can't be deleted; starts as "Dental Clinic" / "Thank you."); opening hours added in migration `…_clinic_opening_hours`
    - [x] Receipt polish (user feedback): details on separate lines (Invoice no. / Visit date / Dentist); "Total paid" instead of "Paid so far"; no "Received by" line (still recorded in the app); opening hours and the receipt message at the bottom. Each payment has a clear **🧾 Receipt** button, and after recording a payment: "✓ Payment R-… recorded" with **🧾 Print receipt**
    - Payments by day and method (for closing up) come with the Today screen in Step 7
- [x] Step 7: Today screen and the daily summary
  - [x] The home page (`/`, "Today" in the menu) is the front desk's screen; it refreshes itself every minute (`src/components/auto-refresh.tsx`)
  - [x] Greeting with the date, and **New appointment** / **New patient** buttons
  - [x] **At a glance**: Booked (not here yet), Waiting, In treatment, Completed, No-show, Received today
  - [x] **Today's appointments per dentist** (with their hours), in time order: time, patient, booking type, status; **one-click next step** (Mark as arrived → Start treatment → Finish treatment, staying on the Today screen; same checks as the appointment page: one shared `applyStatusChange`)
  - [x] **Late arrivals**: still Booked more than 10 minutes after the start are highlighted ("Late 15 min"); after 30 minutes a **No-show** button appears (asks first). Rules in `src/lib/today/board.ts` (tested)
  - [x] **Flags** on each row: medical alerts written out; "Owes … MMK from earlier visits"; finished without an invoice ("Create invoice"); unpaid invoice ("Take payment (… MMK)"); Paid
  - [x] **Daily summary**: payments received today by method (count and amount), reversals, total received today, and the cash that should be in the drawer; **Print summary** opens the printable **daily summary page** (`/summary`, any day with `?date=`, previous / next day) in a new tab: clinic name, totals by method, reversals, cash for the drawer, and every payment of the day. Receipts also open in a new tab. (A preview window inside another app can't print; a new tab in Chrome or Edge can.)
  - [x] **Back to Today**: pages opened from the Today screen (patient, appointment, invoice, new invoice) say "← Today" and lead back there, also after saving or changing a status (`?from=today`, passed on from page to page; `src/lib/back.ts`)
  - [x] No database change needed. Tested: 111 automatic tests; the board and the money checked read-only on real data. The screen itself still needs a browser check
- [ ] Step 8: Burmese translation (built; waiting for a Burmese speaker to check the wording)
  - [x] **Burmese text** for every screen (`messages/my.json`, all 836 texts). Payment app names (KBZPay, WavePay…) stay as they are; MMK is shown as **ကျပ်**; numbers and dates keep Western digits (25,000 · 05/09/2026)
  - [x] **Language switch** "English | မြန်မာ" in the top bar and under the sign-in box. Remembered per browser (a `locale` cookie, kept a year), so each computer at the desk can use its own language
  - [x] **Safety nets**: anything missing in Burmese shows the English text instead of breaking the page (`src/i18n/request.ts`); an automatic test (`src/i18n/messages.test.ts`) checks every English text has a Burmese one, the message syntax is valid, and the placeholders (names, amounts, dates) are the same
  - [x] **Burmese font** (Noto Sans Myanmar, only downloaded when Burmese is shown) and taller lines for Burmese so the letters aren't cut off; the page's `lang` is set (en / my)
  - [x] The five places that had "MMK" typed into the code (Today, daily summary, receipt, Outstanding balances, payment form) now take it from the translation files
  - [ ] A Burmese speaker checks the wording on screen, especially dental and medical words (alerts, treatments) and the receipt
  - [ ] Browser check of every screen in Burmese (long words fitting in buttons and tables, printing a receipt)
  - Notes: tested with 116 automatic tests; the sign-in page checked in English, Burmese and with an unknown cookie value (falls back to English). No database change
- [x] Admin settings, before Step 9 (asked for by the user)
  - [x] **Admin page tidied**: settings listed line by line in three groups (Clinic · Treatments and schedules · Deleted records), each row with an icon, a one-line description and ›, instead of a row of buttons
  - [x] **Staff accounts** (`/admin/staff`, admin only): everyone who can sign in, with role (Admin / Receptionist / No access), Active or Deactivated, and date added
    - **Add staff member**: name, sign-in email, first password (at least 10 characters, typed twice), role. Works with public sign-up switched off
    - Each account: change the **name** or **role** (they are signed out so the new role applies at once), **set a new password** (signs them out), **deactivate** (signed out at once, can't sign in; asks first) or **reactivate**; **history** of every change (who and when; never the password itself)
    - Accounts are never removed, only deactivated, so the history of who did what stays complete
    - Safety: the admin can't change their own role or deactivate themselves (so the clinic can't be left without an admin); only "admin" and "receptionist" can be given as roles (Neon Auth itself would accept any word); every action checks the admin again on the server, and Neon Auth also refuses these calls for anyone who isn't an admin
    - Accounts live in Neon Auth (its admin features, called as the signed-in admin: `src/lib/staff/accounts.ts`); the history is in our `audit_log` (entity `staff`). No database change
  - Tested: 120 automatic tests (form checks in `src/lib/staff/validation.test.ts`); every Neon Auth admin call tried on test branch `e2e-staff` (adding with sign-up off, duplicate email refused, role change, new password, deactivate blocks sign-in and ends the current session, reactivate, a receptionist refused). The screens still need a browser check
- [x] Ready for other clinics: wording and look (before Step 9, asked for by the user)
  - Decision: the app may be sold to other clinics. Plan: **one separate copy per clinic** (its own database and web address), so one clinic's data can never reach another. Everything clinic-specific (name, logo, address, phone, opening hours, receipt message, staff) is set in Admin, not in the code
  - [x] **Wording**: 53 on-screen hints and introductions shortened to one short line; 3 removed (the calendar's long explanation, now a small colour key; the printing tip; a duplicate intro). Error messages were left detailed
  - [x] **Icons instead of typed symbols and emoji** (✓ ⚠ ↩ ✕ ← → 🧾 🖨 📞 💰), from the same icon set everywhere (lucide)
  - [x] **One "Saved" box** for every page (`src/components/notice.tsx`)
  - [x] **Accent colour**: a calm dark teal for main buttons, the current menu item and "Saved" boxes; orange stays for medical alerts only
  - [x] **Top bar**: the clinic's logo and name on the left; the menu; an **account menu** on the right (name, role, language, sign out). On narrow screens the menu gets its own row and scrolls sideways
  - [x] **Branding**: the clinic's name in the browser tab and on the sign-in page; a new app icon (a tooth, `src/app/icon.svg`)
  - [x] **Logo** (Admin → Clinic details): upload a PNG, JPEG or WebP up to 500 KB (checked by its content, not its name; SVG refused as it can hold scripts), preview before uploading, remove; shown in the top bar, on the sign-in page and on receipts; changes in the history. Table `clinic_logo` (migration `20261123120000_clinic_logo`): one row, can't be deleted, type and size checked by the database. If the table is missing, the app shows no logo instead of failing
  - [x] **Same layout on every page**: pages centred with a maximum width; the same back link everywhere (the Deleted pages too); a + icon on every add/new button; one style for empty lists; wide tables scroll sideways on small screens
  - [x] A friendly **Page not found** page
  - Tested: 122 automatic tests; the logo table's rules tried on test branch `e2e-staff` (SVG, too big, picture without type, second row and deleting all refused); the sign-in page, app icon and logo address checked
  - [x] **Logo table added to the production database** (26/11/2026, with the user's approval). Windows Application Control blocks Prisma's migration tool (`schema-engine-windows.exe`, "spawn UNKNOWN"), so the migration's SQL was run in one transaction and recorded in `_prisma_migrations` with the same checksum Prisma uses
  - [x] Fonts are part of the app (`geist`, `@fontsource/noto-sans-myanmar`), not downloaded from Google; the sign-in page builds fresh on each visit (`instant = false`)
  - [ ] Browser check by the user, following [TESTING.md](TESTING.md)
