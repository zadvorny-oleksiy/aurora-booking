# Aurora Booking

> **Portfolio demo.** Aurora Studio is a fictional salon. No real appointments are made, and no real money moves.

Online booking for small service businesses (salons, barbers, studios). Customers pick a service, a specialist and a
free time in three steps, on the website or in a Telegram bot, in English or Ukrainian. They get a confirmation, a
reminder the day before, and a link to move or cancel the booking. The owner manages the calendar, services, staff and
working hours, and sees revenue and busy times in an analytics page.

**Live demo:** [aurora-booking-liart.vercel.app](https://aurora-booking-liart.vercel.app) · **Admin panel:** on the sign-in page, press **“Explore the admin panel
(demo)”**. You get a read-only account; the database rejects every change it tries.
**Demo video (1 min, phone):** [docs/demo.mp4](docs/demo.mp4): booking with the demo payment, the Ukrainian version,
the read-only admin panel and analytics.

<p>
  <img src="docs/screenshots/booking.png" alt="Booking: date, free times, details and payment choice" width="62%">
  <img src="docs/screenshots/mobile-times.png" alt="Booking on a phone" width="30%">
</p>

## Features

**For customers**

- Three-step booking (service → specialist or “any available” → date and time) with shareable URLs at every step.
- Only times that are really free: working hours, breaks, days off, time off, existing bookings and a minimum notice are
  all taken into account.
- Confirmation email with a link to **reschedule or cancel**; a **reminder** email the day before.
- **Telegram bot:** book in the chat, see upcoming bookings, and get confirmations and reminders there (website bookings
  can be connected with one button).
- **Two languages:** English and Ukrainian. The browser's language is used on the first visit, the choice is remembered,
  and emails and bot messages about a booking come in the language it was made in.
- An account page with upcoming and past bookings, where they can be moved or cancelled.
- Pay at the salon or online (mock payment provider, see [Payments](#payments)).
- Works on a phone; labelled fields, keyboard navigation, visible focus.

**For the owner**

- Dashboard (today, this week, cancellations) and a day/week calendar filtered by specialist.
- Booking details with contacts and status (confirmed, completed, cancelled, no-show); manual bookings for phone calls.
- **Analytics:** revenue, bookings, cancellation and no-show rates against the previous period; revenue per day or
  week, popular services, specialist utilisation and a weekday × hour heatmap. Every chart has a table view.
- Services, staff, who does what, weekly hours with breaks, time off; Ukrainian names and descriptions are optional
  fields next to the English ones.
- A read-only demo admin role, and demo data that resets every night.

| Admin calendar (week)                                                     | Paying on a phone                                                       | Confirmation                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| <img src="docs/screenshots/admin-calendar.png" alt="Admin week calendar"> | <img src="docs/screenshots/mobile-payment.png" alt="Demo payment page"> | <img src="docs/screenshots/mobile-confirmed.png" alt="Booking confirmed"> |

## Stack

| Area       | Choice                                                                           |
| ---------- | -------------------------------------------------------------------------------- |
| App        | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| UI         | Tailwind CSS 4, shadcn/ui                                                        |
| Data       | Supabase: Postgres, Auth, Row Level Security, `pg_cron`                          |
| Email      | Resend (production), Mailpit (local)                                             |
| Validation | Zod, shared by forms and server                                                  |
| Tests      | Vitest (unit), Playwright (end-to-end, desktop + mobile, security)               |
| CI/hosting | GitHub Actions, Vercel                                                           |

## Key decisions

### 1. Double bookings are impossible, not just unlikely

The UI hides taken times, but the guarantee lives in the database:

```sql
exclude using gist (
  staff_id with =,
  tstzrange(starts_at, ends_at, '[)') with &&
) where (status <> 'cancelled')
```

Two active bookings of the same specialist cannot overlap, even if two people press “Confirm” in the same millisecond.
The second insert fails with `23P01`; for “any available specialist” the server tries the next free person, otherwise
the customer sees “this time has just been taken” and a refreshed list. An end-to-end test books the same slot from two
browsers.

### 2. Free slots: a pure function with edge-case tests

`getAvailableSlots()` ([src/lib/slots.ts](src/lib/slots.ts)) takes the date, the schedule, busy intervals, the service
length and “now”, and returns start times. No database and no clock inside, so it is easy to test: end of day, breaks,
days off, back-to-back bookings, minimum notice, and both daylight-saving switches (a spring hour that does not exist, and an
autumn hour that happens twice).

The server **recalculates** the slots before saving; the time the browser sent is never trusted.

### 3. Time zones

Everything is stored as `timestamptz` (UTC). Working hours are salon-local (`SALON_TIMEZONE`, default `Europe/Kyiv`)
and converted per day, so the same 09:00 opening is 07:00 UTC in winter and 06:00 UTC in summer. The server's own time
zone is never used.

### 4. Security in the database, not only in the UI

- **Row Level Security on every table.** Guests read only the public catalogue; customers read only their own bookings;
  admins read and write; the demo admin reads everything and writes nothing.
- **Explicit privileges.** API roles start with none and get only what they use, so RLS is a second lock, not the only
  one.
- **No direct writes to bookings.** Guests and customers cannot insert or update bookings through the API at all.
  Bookings are created by a validated, rate-limited server action. That action, and a few other narrow server tasks,
  use the secret key, and each place says why in a comment.
- **Busy times without personal data.** Guests need to know when specialists are busy, but must not read bookings. A
  `SECURITY DEFINER` function returns only `from–to` ranges, for at most 31 days.
- **Rate limiting** (5 attempts per 10 minutes per IP, 3 bookings per hour per email) uses a counter in Postgres, so it
  works across serverless instances. IPs and emails are stored only as SHA-256 hashes.
- **Zod validation** on the server for every action, even when the form already checked.
- **Security headers:** `frame-ancestors 'none'`, `nosniff`, a strict referrer policy and permissions policy; no
  `X-Powered-By`.

These rules are tested the way an attacker would try them: straight against the Supabase API with the public key
([tests/e2e/security.spec.ts](tests/e2e/security.spec.ts)).

### 5. Manage links (reschedule or cancel)

- 32 random bytes; only the SHA-256 hash is stored, so a database copy holds no working links.
- **Newest link wins:** every email that carries a link (confirmation, reminder, "booking moved") issues a new token, and
  older links stop working. Cancelling clears the token.
- **Atomic changes:** cancelling and moving are each one `UPDATE` that re-checks the token, the status, the expiry and
  (for a move) the old start time, so a double click or two open tabs cannot apply a change twice.
- A move keeps the specialist, recalculates free times on the server (ignoring the booking's own time) and is limited to
  three times online; the exclusion constraint still guards against a time taken a moment ago.
- **Opening the link changes nothing.** Email security scanners open every link in a message, so moving or cancelling
  needs a button press (POST).
- The page sends `Referrer-Policy: no-referrer` and is not indexed.

### 6. A demo that cannot be broken

The demo admin is a role (`demo_admin`) that RLS allows to read and nothing else, so the safety does not depend on
hidden buttons. A `pg_cron` job runs `private.reset_demo_data()` every night at 03:00 UTC. It restores the catalogue and
the schedule, removes visitors' bookings and creates sample bookings from eight weeks ago to two weeks ahead, so the
calendar and the analytics page are never empty.

### 7. Email without slowing down the booking

The confirmation is sent with `after()`, once the response has gone out. The customer does not wait for the email
provider, and a failed email is logged instead of undoing the booking. Locally, emails go to Mailpit; without any
provider, they are printed to the console.

### 8. Reminders

A [Vercel Cron](vercel.json) job calls `/api/cron/reminders` once a day (the route checks `CRON_SECRET`). It finds the
confirmed bookings of tomorrow in salon time (23- and 25-hour days around DST included) and **claims** each one with an
`UPDATE … WHERE reminder_sent_at IS NULL` before sending, so a retried or overlapping run never sends twice. Moving a
booking clears the mark, so the new day gets its own reminder.

### 9. Telegram bot

A webhook route, protected by Telegram's secret header. Each step of the conversation is stored in a table (serverless
functions keep no memory) and validated with Zod when read back; buttons carry short, versioned codes (Telegram allows 64
bytes). The booking itself goes through the same `createBooking()` as the website: rate limits, server-side slot check,
exclusion constraint. "Confirm" pressed twice books once, because the session is taken with an atomic `DELETE …
RETURNING`. A shared phone contact is accepted only if it is the sender's own. Website bookings are linked to a chat with
a one-time code in a `t.me/<bot>?start=<code>` link (only its hash is stored).

### 10. Two languages

Every page lives under `/en/…` or `/uk/…` (`app/[lang]`, read with `next/root-params`). The proxy sends a path without a
language (an old link, a typed URL) to the remembered language, else the browser's; server actions read the same choice
from a cookie the proxy keeps in step with the page. Texts live in two typed dictionaries ([src/i18n](src/i18n)): the
Ukrainian one must have exactly the English keys, and a unit test checks it. Zod schemas return message keys that the
server translates, and client components receive ready-made strings, so no dictionary is shipped to the browser. Each
booking stores its language, so the reminder a week later is still in the customer's language; the bot uses the
language of the user's Telegram app.

### 11. REST API for the mobile app

`/api/v1` serves the [Aurora Mobile](https://github.com/zadvorny-oleksiy/aurora-mobile) app: catalogue, free times,
booking, and the customer's own bookings (reschedule, cancel). The app signs in with Supabase Auth and sends the access
token as a Bearer header; the API then queries the database as that user, so the same RLS policies protect it. One error
format, Zod validation, no caching. It reuses the website's server code, so the booking rules live in one place. See
[docs/api.md](docs/api.md).

## Payments

Booking never depends on payment: the time is reserved first. Customers choose **Pay at the salon** (default) or **Pay
online now**. An unfinished online payment falls back to paying at the salon.

The app talks to providers through one small interface ([src/server/payments/provider.ts](src/server/payments/provider.ts)):

```ts
interface PaymentProvider {
  readonly name: string; // stored in payments.provider
  createCheckout(request: CheckoutRequest): Promise<{ providerRef: string; url: string }>;
}
```

The included **mock provider** has its own “hosted payment page” (`/pay/mock/[ref]`) with _Pay_ and _Cancel_ buttons, so
the whole flow can be tried without a merchant account. It asks for no card details. Payment status changes in exactly
one place, `settlePayment()`, with an atomic `pending → paid | failed` update, so a repeated webhook or a double click
changes nothing. The amount always comes from the database.

**Connecting a real provider** (Stripe, LiqPay, WayForPay…):

1. Implement `PaymentProvider`: create the provider's checkout session with the amount, currency and `paymentId`
   metadata, and return its id and URL.
2. Add a webhook route handler (e.g. `src/app/api/payments/stripe/route.ts`). It verifies the provider's signature,
   then calls `settlePayment("stripe", sessionId, "paid" | "failed")`.
3. Register the provider in `getPaymentProvider()`, set `PAYMENT_PROVIDER=stripe`, and add the provider's domain to the
   `form-action` CSP directive.

Refunds are out of scope: a cancelled paid booking is marked “the salon will refund it” for the owner.

## Getting started

Requirements: Node.js 20.9+, Docker (for the local Supabase stack), a Supabase project for the cloud setup.

```bash
npm install
cp .env.example .env.local      # fill in the Supabase URL and keys (see comments in the file)
npx supabase link               # once, to your Supabase project
npm run db:push                 # apply migrations + seed to the cloud project
npm run dev                     # http://localhost:3000
```

**Reminders** need `CRON_SECRET` (any 16+ random characters) in the hosting environment. **Telegram** is optional: create
a bot with [@BotFather](https://t.me/BotFather), set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and
`TELEGRAM_WEBHOOK_SECRET`, deploy, then run `npm run telegram:setup -- https://your-site` once to register the webhook
and the bot's commands (in English and Ukrainian).

Without `RESEND_API_KEY`, emails go to Mailpit (if `MAILPIT_URL` is set) or to the server console. To make yourself an
admin, run in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

### Tests

```bash
npm run check                   # lint + types + Prettier + unit tests
npx supabase start              # local Postgres, Auth and Mailpit in Docker
npm run test:e2e                # Playwright, against an app on :3001 using the local stack
```

End-to-end tests run only against the local stack: the global setup refuses any other database. It resets the demo
data and creates the test admin users. [CI](.github/workflows/ci.yml) runs the same suite on every push and pull request,
with a throwaway stack and random passwords. `node scripts/readme-screenshots.mjs` regenerates the screenshots above, and
`node scripts/demo-video.mjs` records the demo video against the live site (needs ffmpeg for the .mp4).

## Project structure

```
src/app/[lang]/     pages in both languages: book, manage, account, admin (incl. analytics), pay
src/app/api/        cron (reminders) and the Telegram webhook
src/i18n/           languages: config, English and Ukrainian dictionaries, server helpers
src/server/         server-only code: bookings, availability, reminders, Telegram bot, email, payments, Supabase
src/lib/            pure helpers shared by client and server (slots, time zones, analytics, formatting, Zod schemas)
supabase/migrations schema, RLS policies, constraints, functions, demo reset
tests/unit          Vitest
tests/e2e           Playwright (booking, rescheduling, reminders, Telegram, languages, admin, analytics, security…)
```
