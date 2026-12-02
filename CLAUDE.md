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
npm run check         # lint + typecheck + prettier check — run before every commit
npm run format        # auto-format
```

## Conventions

- Server Components by default; add `"use client"` only where interactivity is needed.
- Import via the `@/` alias (`@/components/...`, `@/lib/...`).
- Use `cn()` for conditional class names.
- Keep commits small, one logical change each.
