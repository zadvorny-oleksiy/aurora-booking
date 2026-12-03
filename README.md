# Aurora Booking

> **Portfolio demo.** Aurora Studio is a fictional salon. No real appointments are made, and no real money moves.

Online booking for small service businesses (salons, barbers, studios). Customers pick a service, a specialist and a
free time in three steps and get an email with a one-click cancellation link. The owner manages the calendar, services,
staff and working hours in an admin panel.

**Live demo:** [aurora-booking-liart.vercel.app](https://aurora-booking-liart.vercel.app) · **Admin panel:** on the sign-in page, press **“Explore the admin panel
(demo)”**. You get a read-only account; the database rejects every change it tries.

<p>
  <img src="docs/screenshots/booking.png" alt="Booking: date, free times, details and payment choice" width="62%">
  <img src="docs/screenshots/mobile-times.png" alt="Booking on a phone" width="30%">
</p>

## Features

**For customers**

- Three-step booking (service → specialist or “any available” → date and time) with shareable URLs at every step.
- Only times that are really free: working hours, breaks, days off, time off, existing bookings and a minimum notice are
  all taken into account.
- Confirmation email with a single-use cancellation link; an account page with upcoming and past bookings.
- Pay at the salon or online (mock payment provider, see [Payments](#payments)).
- Works on a phone; labelled fields, keyboard navigation, visible focus.

**For the owner**

- Dashboard (today, this week, cancellations) and a day/week calendar filtered by specialist.
- Booking details with contacts and status (confirmed, completed, cancelled, no-show); manual bookings for phone calls.
- Services, staff, who does what, weekly hours with breaks, time off.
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

### 5. Cancellation links

- 32 random bytes; only the SHA-256 hash is stored, so a database copy holds no working links.
- **Single use:** one atomic `UPDATE` checks the token, the status and the expiry, and clears the token.
- Valid until the appointment starts.
- **Opening the link cancels nothing.** Email security scanners open every link in a message, so cancelling needs a
  button press (POST).
- The page sends `Referrer-Policy: no-referrer` and is not indexed.

### 6. A demo that cannot be broken

The demo admin is a role (`demo_admin`) that RLS allows to read and nothing else, so the safety does not depend on
hidden buttons. A `pg_cron` job runs `private.reset_demo_data()` every night at 03:00 UTC. It restores the catalogue and
the schedule, removes visitors' bookings and creates about 50 sample bookings around today, so the admin panel is never
empty.

### 7. Email without slowing down the booking

The confirmation is sent with `after()`, once the response has gone out. The customer does not wait for the email
provider, and a failed email is logged instead of undoing the booking. Locally, emails go to Mailpit; without any
provider, they are printed to the console.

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
with a throwaway stack and random passwords. `node scripts/readme-screenshots.mjs` regenerates the screenshots above.

## Project structure

```
src/app/            routes, layouts and server actions (book, cancel, account, admin, pay)
src/server/         server-only code: bookings, availability, email, payments, Supabase clients
src/lib/            pure helpers shared by client and server (slots, time zones, formatting, Zod schemas)
supabase/migrations schema, RLS policies, constraints, functions, demo reset
tests/unit          Vitest
tests/e2e           Playwright (booking, cancellation, account, admin, payments, security)
```
