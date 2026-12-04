import { expect, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { uniqueId } from "./helpers";

/**
 * Database-level security checks (Row Level Security, privileges), done the way an attacker would:
 * straight against the API with the public key, bypassing the app. Runs on the local stack.
 */

const url = process.env.E2E_SUPABASE_URL!;
const publishableKey = process.env.E2E_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.E2E_SUPABASE_SECRET_KEY!;
const OLIVIA = "00000000-0000-4000-8000-000000000201";
const WOMENS_CUT = "00000000-0000-4000-8000-000000000101";

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, secretKey, options);
const anon = () => createClient(url, publishableKey, options);

async function signedIn(email: string, password: string) {
  const client = anon();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

async function newCustomer() {
  const id = uniqueId();
  const email = `e2e-sec-${id}@example.com`;
  const password = `e2e-${id}-pass`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return { userId: data.user.id, client: await signedIn(email, password) };
}

/** A booking far in the future (no clash with other tests), owned by `customerId`. */
async function bookingFor(customerId: string | null) {
  const minutes = Math.floor(Math.random() * 100_000) * 60_000;
  const start = new Date(Date.UTC(2030, 0, 1) + minutes);
  const { data, error } = await service
    .from("bookings")
    .insert({
      service_id: WOMENS_CUT,
      staff_id: OLIVIA,
      customer_id: customerId,
      customer_name: "Private Person",
      customer_email: "private@example.com",
      customer_phone: "+380 44 000 0000",
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

let alice: { userId: string; client: SupabaseClient };
let bob: { userId: string; client: SupabaseClient };
let aliceBooking: string;

test.beforeAll(async () => {
  alice = await newCustomer();
  bob = await newCustomer();
  aliceBooking = await bookingFor(alice.userId);
});

test.describe("guests (public key, not signed in)", () => {
  test("cannot read bookings or time off", async () => {
    const bookings = await anon().from("bookings").select("customer_email").limit(1);
    expect(bookings.error?.code).toBe("42501"); // permission denied
    const timeOff = await anon().from("time_off").select("reason").limit(1);
    expect(timeOff.error?.code).toBe("42501");
    const payments = await anon().from("payments").select("id").limit(1);
    expect(payments.error?.code).toBe("42501");
  });

  test("cannot create a booking directly, skipping the server checks", async () => {
    const { error } = await anon().from("bookings").insert({
      service_id: WOMENS_CUT,
      staff_id: OLIVIA,
      customer_name: "Hacker",
      customer_email: "h@example.com",
      customer_phone: "+380 44 000 0000",
      starts_at: "2030-06-01T03:00:00Z",
      ends_at: "2030-06-01T04:00:00Z",
    });
    expect(error?.code).toBe("42501");
  });

  test("cannot call server-only functions", async () => {
    const limit = await anon().rpc("consume_rate_limit", {
      p_key: "x",
      p_max: 1,
      p_window_seconds: 60,
    });
    expect(limit.error).not.toBeNull();
    const hours = await anon().rpc("admin_set_working_hours", { p_staff_id: OLIVIA, p_hours: [] });
    expect(hours.error).not.toBeNull();
  });

  test("busy times expose time ranges only, for at most 31 days", async () => {
    const ok = await anon().rpc("get_busy_intervals", {
      p_staff_ids: [OLIVIA],
      p_from: "2030-01-01T00:00:00Z",
      p_to: "2030-01-31T00:00:00Z",
    });
    expect(ok.error).toBeNull();
    for (const row of ok.data ?? []) {
      expect(Object.keys(row).sort()).toEqual(["ends_at", "staff_id", "starts_at"]);
    }
    const tooLong = await anon().rpc("get_busy_intervals", {
      p_staff_ids: [OLIVIA],
      p_from: "2030-01-01T00:00:00Z",
      p_to: "2030-03-01T00:00:00Z",
    });
    expect(tooLong.error?.message).toContain("31 days");
  });
});

test.describe("customers", () => {
  test("see their own booking, but not someone else's", async () => {
    const own = await alice.client.from("bookings").select("id").eq("id", aliceBooking);
    expect(own.data).toHaveLength(1);

    const other = await bob.client
      .from("bookings")
      .select("id, customer_email")
      .eq("id", aliceBooking);
    expect(other.error).toBeNull();
    expect(other.data).toHaveLength(0); // RLS hides it as if it did not exist
  });

  test("cannot change or cancel bookings directly", async () => {
    const { data } = await alice.client
      .from("bookings")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", aliceBooking)
      .select("id");
    expect(data ?? []).toHaveLength(0);
    const check = await service.from("bookings").select("status").eq("id", aliceBooking).single();
    expect(check.data?.status).toBe("confirmed");
  });

  test("cannot mark a booking as paid", async () => {
    const insert = await alice.client.from("payments").insert({
      booking_id: aliceBooking,
      provider: "mock",
      amount_cents: 1,
      currency: "EUR",
      status: "paid",
      paid_at: new Date().toISOString(),
    });
    expect(insert.error?.code).toBe("42501");
    const read = await alice.client.from("payments").select("id").eq("booking_id", aliceBooking);
    expect(read.data ?? []).toHaveLength(0);
  });

  test("cannot make themselves admin, but can change their name", async () => {
    const role = await alice.client
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", alice.userId);
    expect(role.error?.code).toBe("42501"); // no privilege on the role column

    const name = await alice.client
      .from("profiles")
      .update({ full_name: "Alice New" })
      .eq("id", alice.userId)
      .select("full_name, role")
      .single();
    expect(name.data).toEqual({ full_name: "Alice New", role: "customer" });
  });

  test("cannot read other customers' profiles", async () => {
    const { data } = await alice.client.from("profiles").select("id").eq("id", bob.userId);
    expect(data).toHaveLength(0);
  });

  test("cannot use admin functions", async () => {
    const { error } = await alice.client.rpc("admin_set_staff_services", {
      p_staff_id: OLIVIA,
      p_service_ids: [],
    });
    expect(error?.code).toBe("42501");
  });
});

test.describe("demo admin", () => {
  test("reads everything but every write is rejected by the database", async () => {
    const demo = await signedIn(process.env.DEMO_ADMIN_EMAIL!, process.env.DEMO_ADMIN_PASSWORD!);

    const read = await demo.from("bookings").select("id, customer_email").eq("id", aliceBooking);
    expect(read.data).toHaveLength(1);

    const update = await demo
      .from("bookings")
      .update({ status: "no_show" })
      .eq("id", aliceBooking)
      .select("id");
    expect(update.data ?? []).toHaveLength(0);

    const insert = await demo.from("services").insert({
      name: "Hacked",
      duration_min: 30,
      price_cents: 0,
    });
    expect(insert.error?.code).toBe("42501");

    const remove = await demo.from("staff").delete().eq("id", OLIVIA).select("id");
    expect(remove.data ?? []).toHaveLength(0);

    const hours = await demo.rpc("admin_set_working_hours", { p_staff_id: OLIVIA, p_hours: [] });
    expect(hours.error?.code).toBe("42501");

    const unchanged = await service
      .from("bookings")
      .select("status")
      .eq("id", aliceBooking)
      .single();
    expect(unchanged.data?.status).toBe("confirmed");
  });
});

test.describe("HTTP", () => {
  test("pages send security headers", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("pages with a booking token never leak it to other sites", async ({ request }) => {
    for (const path of ["", "/reschedule"]) {
      const response = await request.get(`/manage/${"A".repeat(43)}${path}`);
      expect(await response.text()).toContain('<meta name="referrer" content="no-referrer"');
    }
  });
});
