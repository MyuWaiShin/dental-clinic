# Test plan: the whole app, by hand

Go through this before the app goes online. Each line is one thing to try and
what should happen (after the →). Tick it when it works; if it doesn't, note
the line, what you did and what you saw (a screenshot helps).

## Before you start

- **Two browsers** (for example Chrome and Edge), or one normal and one private
  window. Sign in as **admin** in one and as **receptionist** in the other. Some
  tests need two people working at the same time.
- Name everything you create while testing with **TEST** (e.g. "TEST Aye Aye"),
  so it's easy to spot.
- **Important:** payments can never be deleted, only reversed. Everything you
  create now stays in this database. Before the clinic really starts, we'll
  set it up with a fresh, empty database, so test freely.
- Times are Myanmar time; dates are DD/MM/YYYY everywhere.

---

## 1. Signing in and access

- [ ] Wrong password → "Email or password is wrong", no way in
- [ ] Empty email or password → a message under the empty box
- [ ] Correct details → the Today screen
- [ ] Sign-in page shows the clinic's name (and logo, once there is one) and English | မြန်မာ
- [ ] Browser tab shows the clinic's name and the tooth icon
- [ ] Account menu (your name, top right) → shows your name and role, language, Sign out
- [ ] Sign out → back to sign-in; pressing the browser's back button doesn't show the app
- [ ] As **receptionist**: there is no Admin in the menu; typing `/admin` in the address bar → sent to Today
- [ ] Typing a nonsense address (e.g. `/abc`) → "Page not found" with a button to Today

## 2. Language

- [ ] Account menu → မြန်မာ → the page switches to Burmese at once, same page
- [ ] Go through a few pages in Burmese: the letters aren't cut off at the top or bottom; buttons and tables still fit
- [ ] Close the browser and open it again → still Burmese (remembered per browser)
- [ ] The other browser stays in its own language
- [ ] Numbers and dates stay 0–9 (25,000 · 05/09/2026); money shows ကျပ်
- [ ] Switch back to English

## 3. Admin (as admin)

**Admin page**
- [ ] Settings are in three groups, one per line, each with a short description; every row opens its page

**Clinic details**
- [ ] Change the phone and opening hours, Save → "Saved"; the change appears in History
- [ ] Empty the clinic name, Save → refused with a message
- [ ] **Logo:** Choose a picture → preview appears → Upload logo → "Logo saved"; it shows in the top bar, on the sign-in page and on a receipt
- [ ] Try a picture bigger than 500 KB → refused, nothing uploaded
- [ ] Try a PDF or other file → refused
- [ ] Remove logo → asks first → logo gone everywhere, the name still shows

**Staff accounts**
- [ ] List shows everyone with role, Active / Deactivated and date added; you are marked "(you)"
- [ ] Add staff member (TEST) with a short password → refused; passwords that don't match → refused
- [ ] Add with an email that already has an account → refused
- [ ] Add properly as receptionist → their page opens with "Account added"; they can sign in (try in the other browser)
- [ ] Change their role to admin → they're signed out; after signing in again they see Admin
- [ ] Set a new password → they're signed out; the old password no longer works, the new one does
- [ ] Deactivate (asks first) → they're signed out at once and can't sign in; the list shows Deactivated
- [ ] Reactivate → they can sign in again
- [ ] Your own account: no role choice and no Deactivate button
- [ ] History on their page lists every change (never the password itself)

**Deleted records** (try after section 4–6, when you've deleted something)
- [ ] Deleted patients / dentists / booking types list what was deleted, by whom and when
- [ ] Restore → it's back in its normal list

## 4. Dentists and working hours

- [ ] As admin, add a TEST dentist with a colour → appears in the list
- [ ] Add weekly hours (e.g. Mon–Fri 09:00–17:00) → shown on the week view
- [ ] Add hours that overlap existing ones → refused with the days named
- [ ] Hours with an end ("until 1 month") → after that date they no longer show
- [ ] As receptionist, add **leave** for one day → that day shows as not working
- [ ] Leave for part of a day (e.g. 13:00–15:00) → only that part is grey
- [ ] Leave that covers a booked appointment → a warning with the number of appointments; asks before saving
- [ ] Extra shift on a Saturday → that Saturday shows as working
- [ ] Untick Active → warning if they have upcoming appointments; they no longer get new bookings
- [ ] Delete (asks first) → gone from lists and the calendar; restore it from Admin

## 5. Booking types

- [ ] Add a fixed-price type (e.g. TEST Scaling, 30 min, 25,000) → in the list with "25,000 MMK"
- [ ] Add a price range (e.g. TEST Braces, from 1,500,000 to 4,000,000) and one with no upper limit → shown as a range / "From …"
- [ ] Price with letters, or over 100,000,000 → refused
- [ ] "Some dentists only" → only those dentists are offered when booking this type
- [ ] Change the price → existing bookings keep their old price; History shows before → after
- [ ] As receptionist: can see the list but can't add or change

## 6. Patients

- [ ] Add a TEST patient: name (try Burmese letters), date of birth typed as 05091985 → becomes 05/09/1985
- [ ] Phone in other forms (+959…, with spaces) → saved the same way; a wrong phone → refused
- [ ] Date of birth in the future → refused
- [ ] Add a second patient with the **same phone** → warning "may already be registered"; you can open the other one or save anyway
- [ ] Add medical alerts (allergy, medication) → shown in orange at the top of the patient's page
- [ ] Search by name, by phone, by number (P-12) → found
- [ ] Sort options (last changed, newest, oldest, A–Z, last visit, next appointment) → order changes
- [ ] "Booked this week" tab → patients with appointments this week / next week, with a call link
- [ ] Edit the same patient in both browsers, save in one, then the other → the second is refused ("someone else changed…")
- [ ] Delete (asks first) → gone from lists and search; admin can restore

## 7. Calendar and booking

- [ ] Calendar → Today tab shows one column per working dentist; the colour key below explains the colours
- [ ] Book appointment tab: week view with numbers booked; previous / next week; pick a month and year
- [ ] Click a free spot → the booking form opens with that dentist, date and time filled in
- [ ] Book an existing patient → appears on the calendar
- [ ] Book a **new** patient on the same form → patient and appointment are both created
- [ ] A patient with alerts → their alerts show as soon as you pick them; ⚠ on the calendar block
- [ ] "Find next available slot" → suggests the next free time; with "any dentist" too
- [ ] Book outside the dentist's hours → needs ticking "Book anyway"; the block has a dashed border
- [ ] **Double booking:** in both browsers, open the same free slot for the same dentist and book both → the second is refused
- [ ] The same patient at the same time with two dentists → refused
- [ ] Drag an appointment to another time or dentist → moves; to a not-working time → asks first
- [ ] Reschedule from the appointment page → new time saved; history shows the change

## 8. An appointment through the day

- [ ] Before its day: "Mark as arrived" isn't offered yet
- [ ] On the day: Mark as arrived → Start treatment → Finish treatment; each step shows the time and who
- [ ] Undo last step works at each stage
- [ ] Cancel with a reason → shown as Cancelled with the reason; the time becomes free
- [ ] Cancel without a reason → refused
- [ ] No-show → only possible on the day; marked; can be undone (unless someone booked the slot meanwhile)

## 9. Invoices

- [ ] Before the patient has arrived → no "Create invoice"
- [ ] After arrival → Create invoice: the treatment is the first line with its price
- [ ] For a price-range treatment → the price must be typed; outside the range needs "I've checked it"
- [ ] Add items: another treatment, X-ray, Medication, or something typed → totals add up as you type
- [ ] Discount by amount and by % (e.g. 10% of 25,000 = 2,500) → total correct; reason optional
- [ ] Discount larger than the subtotal → refused
- [ ] Only one invoice per visit: Create invoice in both browsers at once → the second is refused, with a link to open the existing invoice
- [ ] Edit items after saving → history shows before → after

## 10. Payments and receipts

- [ ] Record a part payment (e.g. 10,000 of 25,000, KBZPay) → status Part paid, Remaining 15,000
- [ ] Pay the rest in cash → status Paid; Record payment disappears
- [ ] Pay more than remaining → refused
- [ ] **Two at once:** in both browsers pay the full remaining amount → the second is refused
- [ ] Receipt button → receipt in a new tab: clinic details and logo, items, this payment, total paid and remaining **as of that payment**
- [ ] Print the receipt (Chrome or Edge) → only the receipt prints, no menu or buttons
- [ ] Reverse a payment (reason required) → crossed through with who, when and why; Remaining goes back up; its receipt shows REVERSED
- [ ] Reverse the same payment again → not possible
- [ ] Edit the invoice so its total is below what's paid → refused

## 11. Today screen and daily summary

- [ ] Greeting with today's date; New appointment / New patient buttons work
- [ ] "Today at a glance" numbers match the appointments
- [ ] Appointments per dentist in time order; the next-step button works and stays on Today
- [ ] A Booked appointment more than 10 minutes past its time → "Late"; after 30 minutes a No-show button (asks first)
- [ ] Flags: medical alerts, money owed from earlier visits, completed without invoice, Take payment
- [ ] Open a patient / appointment / invoice from Today → the back link says "Today" and leads back, even after saving
- [ ] Daily summary: totals by payment method, reversals, total received, cash for the drawer → match the payments you made
- [ ] Print summary → opens the summary page in a new tab; previous / next day work; prints cleanly
- [ ] Leave Today open for a few minutes → it refreshes itself

## 12. Outstanding balances

- [ ] Patients → Outstanding balances: everyone who still owes, largest first, with number of invoices, oldest date and a call link
- [ ] The overall total matches the sum of the rows
- [ ] Pay one off → they disappear from the list

## 13. Look and screens

- [ ] Every page: title at the top, the main button on the right, the back link in the same place
- [ ] "Saved" messages all look the same (teal box with a tick)
- [ ] Make the browser window narrow (or use a tablet): the menu scrolls sideways, tables scroll sideways, nothing is cut off
- [ ] Zoom the browser to 125% and 150% → still usable
- [ ] Wording: no hint is confusing or too long (note any you'd change)

## 14. Finally

- [ ] Note anything that felt slow, confusing, or that you'd word differently
- [ ] A Burmese speaker reads through the Burmese screens (especially medical alerts and the receipt)
