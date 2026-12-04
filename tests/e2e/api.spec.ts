import { expect, test, type APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { uniqueId } from "./helpers";

/**
 * The REST API used by the mobile app (/api/v1), called the way the app calls it: JSON over HTTP,
 * with the Supabase access token as a Bearer header. Includes the "someone else's booking" checks.
 */

const url = process.env.E2E_SUPABASE_URL!;
const publishableKey = process.env.E2E_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.E2E_SUPABASE_SECRET_KEY!;
const WOMENS_CUT = "00000000-0000-4000-8000-000000000101";
const OLIVIA = "00000000-0000-4000-8000-000000000201";

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, secretKey, options);

type Slot = { start: string; end: string; staffIds: string[] };

/** A new confirmed customer; returns the access token the app would send. */
async function newCustomerToken() {
  const id = uniqueId();
  const email = `e2e-api-${id}@example.com`;
  const password = `e2e-${id}-pass`;
  const { error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(url, publishableKey, options);
  const { data, error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { email, token: data.session.access_token };
}

/** Each call looks like a different device, so the per-IP booking limit is not shared. */
function deviceHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` };
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

function rand() {
  return Math.floor(Math.random() * 254) + 1;
}

/** The salon-time date `days` from today. */
function dayFromToday(days: number) {
  const date = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(date);
}

/** Free times of Olivia for a women's cut, on the first day (from tomorrow) that has some. */
async function freeSlots(request: APIRequestContext, fromDay = 1) {
  for (let day = fromDay; day < fromDay + 21; day++) {
    const res = await request.get(
      `/api/v1/availability?serviceId=${WOMENS_CUT}&staffId=${OLIVIA}&date=${dayFromToday(day)}`,
    );
    expect(res.status()).toBe(200);
    const { slots } = (await res.json()) as { slots: Slot[] };
    if (slots.length >= 2) return slots;
  }
  throw new Error("No free times in the next three weeks");
}

async function book(request: APIRequestContext, startsAt: string, token?: string) {
  const id = uniqueId();
  return request.post("/api/v1/bookings", {
    headers: deviceHeaders(token),
    data: {
      serviceId: WOMENS_CUT,
      staffId: OLIVIA,
      startsAt,
      customerName: `API Customer ${id}`,
      customerEmail: `e2e-api-booking-${id}@example.com`,
      customerPhone: "+380 44 123 4567",
    },
  });
}

test.describe("public catalogue", () => {
  test("salon, services, staff and free times", async ({ request }) => {
    const salon = await (await request.get("/api/v1/salon")).json();
    expect(salon).toMatchObject({ name: "Aurora Studio", demo: true, timeZone: "Europe/Kyiv" });

    const services = await request.get("/api/v1/services?lang=uk");
    expect(services.headers()["cache-control"]).toBe("no-store");
    const { services: list } = await services.json();
    expect(list.find((s: { id: string }) => s.id === WOMENS_CUT)).toBeTruthy();

    const { staff } = await (await request.get(`/api/v1/staff?serviceId=${WOMENS_CUT}`)).json();
    expect(staff.map((s: { id: string }) => s.id)).toContain(OLIVIA);

    const slots = await freeSlots(request);
    expect(slots[0].staffIds).toEqual([OLIVIA]);
  });

  test("bad query parameters get a 400 in the shared error format", async ({ request }) => {
    const res = await request.get("/api/v1/availability?serviceId=nope&date=tomorrow");
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: "bad_request", message: expect.any(String) },
    });
    expect((await request.get("/api/v1/staff")).status()).toBe(400);
  });
});

test.describe("booking as a guest", () => {
  test("validation errors name the fields, in the requested language", async ({ request }) => {
    const res = await request.post("/api/v1/bookings?lang=uk", {
      headers: deviceHeaders(),
      data: { serviceId: WOMENS_CUT, staffId: "any", customerEmail: "not-an-email" },
    });
    expect(res.status()).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("validation_failed");
    expect(Object.keys(error.fields)).toEqual(
      expect.arrayContaining(["startsAt", "customerName", "customerEmail", "customerPhone"]),
    );
  });

  test("books a free time once; the same time again is a 409", async ({ request }) => {
    const [slot] = await freeSlots(request);
    const first = await book(request, slot.start);
    expect(first.status()).toBe(201);
    const { booking } = await first.json();
    expect(booking).toMatchObject({ status: "confirmed", startsAt: slot.start, staffId: OLIVIA });

    const second = await book(request, slot.start);
    expect(second.status()).toBe(409);
    expect((await second.json()).error.code).toBe("slot_unavailable");
  });
});

test.describe("signed-in customer", () => {
  test("my bookings: book, see, reschedule, cancel", async ({ request }) => {
    const { token } = await newCustomerToken();
    const auth = { authorization: `Bearer ${token}` };
    const [slot] = await freeSlots(request, 3);

    const created = await book(request, slot.start, token);
    expect(created.status()).toBe(201);
    const { booking } = await created.json();

    const list = await (await request.get("/api/v1/me/bookings", { headers: auth })).json();
    expect(list.bookings.map((b: { id: string }) => b.id)).toEqual([booking.id]);
    expect(list.bookings[0]).toMatchObject({ canCancel: true, canReschedule: true });

    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv" }).format(
      new Date(slot.start),
    );
    const options = await request.get(
      `/api/v1/me/bookings/${booking.id}/availability?date=${date}`,
      {
        headers: auth,
      },
    );
    const { slots } = (await options.json()) as { slots: Slot[] };
    expect(slots.map((s) => s.start)).not.toContain(slot.start);
    const newTime = slots[slots.length - 1].start;

    const moved = await request.post(`/api/v1/me/bookings/${booking.id}/reschedule`, {
      headers: auth,
      data: { startsAt: newTime },
    });
    expect(moved.status()).toBe(200);
    expect((await moved.json()).booking).toMatchObject({ startsAt: newTime, rescheduleCount: 1 });

    const cancelled = await request.post(`/api/v1/me/bookings/${booking.id}/cancel`, {
      headers: auth,
    });
    expect(cancelled.status()).toBe(200);
    expect((await cancelled.json()).booking).toMatchObject({
      status: "cancelled",
      canCancel: false,
      canReschedule: false,
    });

    const again = await request.post(`/api/v1/me/bookings/${booking.id}/cancel`, { headers: auth });
    expect(again.status()).toBe(400);
  });

  test("someone else's booking cannot be read, moved or cancelled", async ({ request }) => {
    const alice = await newCustomerToken();
    const bob = await newCustomerToken();
    const [slot] = await freeSlots(request, 5);
    const { booking } = await (await book(request, slot.start, alice.token)).json();
    const asBob = { authorization: `Bearer ${bob.token}` };

    expect(
      (await request.get(`/api/v1/me/bookings/${booking.id}`, { headers: asBob })).status(),
    ).toBe(404);
    const bobsList = await (await request.get("/api/v1/me/bookings", { headers: asBob })).json();
    expect(bobsList.bookings).toEqual([]);

    const cancel = await request.post(`/api/v1/me/bookings/${booking.id}/cancel`, {
      headers: asBob,
    });
    expect(cancel.status()).toBe(404);
    const move = await request.post(`/api/v1/me/bookings/${booking.id}/reschedule`, {
      headers: asBob,
      data: { startsAt: slot.end },
    });
    expect(move.status()).toBe(404);

    const still = await request.get(`/api/v1/me/bookings/${booking.id}`, {
      headers: { authorization: `Bearer ${alice.token}` },
    });
    expect((await still.json()).booking).toMatchObject({
      status: "confirmed",
      startsAt: slot.start,
    });
  });

  test("no token or a forged token is a 401", async ({ request }) => {
    expect((await request.get("/api/v1/me/bookings")).status()).toBe(401);
    const forged = { authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.forged" };
    const res = await request.get("/api/v1/me/bookings", { headers: forged });
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("unauthorized");
    // A bad token on booking is not silently treated as a guest.
    const [slot] = await freeSlots(request, 7);
    const booking = await request.post("/api/v1/bookings", {
      headers: { ...forged, "x-forwarded-for": "10.9.9.9" },
      data: { startsAt: slot.start },
    });
    expect(booking.status()).toBe(401);
  });
});
