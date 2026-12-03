# Aurora Booking — project rules

@AGENTS.md

Online booking service for small businesses. Demo business: **Aurora Studio**, a fictional salon.
This is a **portfolio demo**: the UI and README must say so clearly.

The full spec lives in `project-1-booking-spec.md` (local only, gitignored). Work **one stage at a time**; do not start
the next stage unless asked.

## Stack

Next.js (App Router, `src/`) + TypeScript · Tailwind CSS v4 + shadcn/ui (Base UI) · Supabase (Postgres, Auth, RLS) ·
Resend · Zod · Vitest + Playwright · Vercel.

## Language

- UI text, README, code comments, commit messages: **English**.

## Folder structure

| Path                   | Purpose                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `src/app/`             | Routes, layouts, server actions co-located with routes                                   |
| `src/components/ui/`   | shadcn/ui primitives (generated — add via `npx shadcn add`, avoid hand edits)            |
| `src/components/`      | App-specific components                                                                  |
| `src/server/`          | Server-only code: DB access, email, slot calculation. Starts with `import "server-only"` |
| `src/lib/`             | Shared pure helpers, safe on client and server                                           |
| `src/lib/validation/`  | Zod schemas, shared by forms and server                                                  |
| `src/hooks/`           | Client React hooks                                                                       |
| `supabase/migrations/` | SQL migrations (schema, RLS policies, constraints)                                       |
| `tests/unit/`          | Vitest tests                                                                             |
| `tests/e2e/`           | Playwright tests                                                                         |

## Non-negotiable rules

1. **Secrets:** never commit real keys. Only `.env.example` (empty values) is in git. `SUPABASE_SECRET_KEY` and
   `RESEND_API_KEY` are used only in `src/server/` — never in client components or `NEXT_PUBLIC_*` vars.
2. **Validation:** every server action / route handler validates input with Zod on the server, even if the form already did.
3. **RLS on every table.** A customer can only read their own bookings. New table ⇒ policies in the same migration.
4. **No double bookings** — enforced in the database (exclusion constraint), not only in the UI.
5. **Time:** store timestamps as `timestamptz` in UTC; convert to `SALON_TIMEZONE` only for display. Never use the
   server's local time zone.
6. **Cancel tokens:** random, single-use, with expiry; store only a hash.
7. **Accessibility & mobile:** labelled form fields, keyboard navigation, sufficient contrast, works on a phone.
8. Slot-calculation logic is a pure function with unit tests for edge cases (end of day, breaks, days off, DST).

## Commands

```bash
npm run dev           # dev server (http://localhost:3000)
npm run build         # production build
npm run check         # lint + typecheck + prettier check + unit tests — run before every commit
npm test              # Vitest unit tests (tests/unit)
npm run test:e2e      # Playwright, against an app on :3001 connected to the LOCAL stack (`supabase start`)
npm run format        # auto-format
npm run db:push       # apply new migrations + seed to the linked cloud Supabase project
npm run db:types      # regenerate src/lib/supabase/database.types.ts from the cloud schema
```

CI (`.github/workflows/ci.yml`): `npm run check` + `npm audit`, then e2e against a throwaway local Supabase stack.

## Database (Supabase, cloud project)

- Supabase CLI v3: commands target the **local** stack by default; cloud needs `--remote` (already in the npm scripts).
- Schema changes = a **new** migration file in `supabase/migrations/` (`YYYYMMDDHHMMSS_name.sql`). Never edit a
  migration that has been pushed.
- Roles live in `profiles.role` (`customer` / `admin` / `demo_admin`). New users always get `customer` (DB trigger).
  Roles are changed only via SQL in the Supabase dashboard — the API cannot update `role` (column privilege).
- RLS helper functions live in the `private` schema (not exposed through the Data API):
  `private.is_admin()` for writes, `private.can_read_admin_data()` for admin reads (admin + demo_admin).
- Guests/customers have no insert/update policies on `bookings`: creating/cancelling goes through validated,
  rate-limited server code.
- `src/server/supabase.ts` → `createClient()` acts as the current user (RLS applies). Use the secret key only for
  narrowly scoped server tasks that RLS cannot express, and say why in a comment.
- In pages, code that reads cookies/session/`searchParams` must be inside `<Suspense>` (`cacheComponents` is on);
  call `await io()` (from `next/cache`) before `new Date()` in a Server Component.
- Supabase clients: `createClient()` (user session), `createPublicClient()` (guest, no cookies — usable in
  `"use cache"`), `createAdminClient()` (secret key, server-only, narrowly scoped).
- Local stack: the linked project pins PostgREST `v17.1`, which has no public image. For `supabase start`, move
  `supabase/.temp/rest-version` aside and restore it afterwards.
- `middleware.ts` is called `proxy.ts` in Next.js 16; it only refreshes the session, it does not authorize.

## Conventions

- Server Components by default; add `"use client"` only where interactivity is needed.
- Import via the `@/` alias (`@/components/...`, `@/lib/...`).
- Use `cn()` for conditional class names.
- Keep commits small, one logical change each.
