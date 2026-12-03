-- Stage 8 (optional): online payments behind a provider interface.
--
-- A booking without a payment row is paid at the salon (the default). Choosing "pay online"
-- creates one payment row per checkout attempt. Only server code (secret key) writes here: the
-- status changes when the payment provider confirms it, never because the browser says so.

create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  -- Which implementation of the PaymentProvider interface handled it, e.g. 'mock', 'stripe'.
  provider text not null check (provider ~ '^[a-z][a-z0-9_]{1,30}$'),
  -- The provider's own id for the checkout (Stripe: Checkout Session id). Set once the checkout exists.
  provider_ref text unique check (char_length(provider_ref) <= 255),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status public.payment_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  constraint payments_paid_at_matches_status
    check ((status in ('paid', 'refunded')) = (paid_at is not null))
);

create index payments_booking_id_idx on public.payments (booking_id);

alter table public.payments enable row level security;

-- Admins and the demo admin see payments on the booking page. Nobody writes through the API.
create policy "Admins read payments"
  on public.payments for select to authenticated
  using ((select private.can_read_admin_data()));

grant select on public.payments to authenticated;
grant select, insert, update on public.payments to service_role;
