# REST API (v1)

JSON API used by the [Aurora Mobile](https://github.com/zadvorny-oleksiy/aurora-mobile) app. It runs inside this
Next.js app (`src/app/api/v1/`) and reuses the same server code as the website: free slots, double-booking protection,
rate limits, emails. No business rule is implemented twice.

Base URL: `https://aurora-booking-liart.vercel.app/api/v1`

## Conventions

- **Auth:** endpoints under `/me` need `Authorization: Bearer <Supabase access token>`. The app gets the token from
  Supabase Auth (email + password). The server verifies it, then queries the database **as that user**, so Row Level
  Security applies. A missing, malformed or expired token is `401`; it is never silently treated as a guest.
- **Language:** `?lang=en|uk`, else `Accept-Language`, else English. Affects service names and error messages.
- **Times:** ISO 8601 in UTC (`2026-12-07T07:00:00.000Z`). A `date` parameter is a calendar day in the salon's time
  zone (`GET /salon` → `timeZone`).
- **Money:** integer minor units (`priceCents`) in the salon's `currency`.
- **Caching:** every response has `Cache-Control: no-store`.
- **Errors:** always the same shape. `fields` is present only for `validation_failed`.

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Some fields are invalid.",
    "fields": { "customerEmail": ["Enter a valid email address."] }
  }
}
```

| Code                | HTTP | Meaning                                                             |
| ------------------- | ---- | ------------------------------------------------------------------- |
| `bad_request`       | 400  | Bad query parameters, or the action is not allowed for this booking |
| `validation_failed` | 400  | Body failed validation; see `fields`                                |
| `unauthorized`      | 401  | No valid Bearer token                                               |
| `not_found`         | 404  | Unknown booking, or someone else's booking                          |
| `slot_unavailable`  | 409  | The time was taken a moment ago                                     |
| `limit_reached`     | 409  | The booking was moved too many times online                         |
| `rate_limited`      | 429  | Too many booking attempts from this device or email                 |
| `internal`          | 500  | Unexpected error (details are only in the server log)               |

## Public endpoints

### `GET /salon`

```json
{
  "name": "Aurora Studio",
  "demo": true,
  "timeZone": "Europe/Kyiv",
  "currency": "EUR",
  "calendarDays": 14,
  "maxDaysAhead": 60,
  "maxReschedules": 3
}
```

### `GET /services`

`{ "services": [{ "id", "name", "description", "durationMin", "priceCents" }] }`

### `GET /staff?serviceId=<uuid>`

Staff who perform the service: `{ "staff": [{ "id", "name", "bio" }] }`

### `GET /availability?serviceId=<uuid>&staffId=<uuid|any>&date=YYYY-MM-DD`

Free start times. With `staffId=any`, each time lists everyone free then.

`{ "date": "2026-12-07", "timeZone": "Europe/Kyiv", "slots": [{ "start", "end", "staffIds": ["<uuid>"] }] }`

### `POST /bookings`

Guests and signed-in customers. With a Bearer token the booking is linked to the account.

```json
{
  "serviceId": "<uuid>",
  "staffId": "<uuid>|any",
  "startsAt": "2026-12-07T07:00:00.000Z",
  "customerName": "Ann Smith",
  "customerEmail": "ann@example.com",
  "customerPhone": "+380 44 123 4567"
}
```

`201 { "booking": Booking }`. The free time is recalculated on the server; the database's exclusion constraint makes a
double booking impossible even for two simultaneous requests (`409 slot_unavailable`). The confirmation email is sent
after the response.

## Customer endpoints (Bearer token)

`Booking` = `{ "id", "status", "startsAt", "endsAt", "serviceId", "serviceName", "priceCents", "staffId", "staffName", "rescheduleCount", "canCancel", "canReschedule" }`.
`canCancel` and `canReschedule` are decided on the server, so the app does not re-implement the rules.

| Endpoint                                          | Does                                                         |
| ------------------------------------------------- | ------------------------------------------------------------ |
| `GET /me/bookings`                                | Own bookings, newest first: `{ "bookings": [Booking] }`      |
| `GET /me/bookings/:id`                            | One own booking: `{ "booking": Booking }`                    |
| `GET /me/bookings/:id/availability?date=`         | Free times to move it to (same service and specialist)       |
| `POST /me/bookings/:id/reschedule` `{ startsAt }` | Move it; the customer gets an email with the new manage link |
| `POST /me/bookings/:id/cancel`                    | Cancel it; the customer gets an email                        |

Someone else's booking id answers `404`, exactly like an id that does not exist: the API does not reveal that it
exists. Tested in [tests/e2e/api.spec.ts](../tests/e2e/api.spec.ts).

## Push notifications

The app registers its Expo push token with `PUT /me/push-token`. Tokens live in `push_tokens` (RLS: a user sees and
deletes only their own; registering goes through the `register_push_token` SQL function, so a phone moves to whoever
signed in on it last). The server sends through the Expo push service:

- the day-before reminder (the same daily job as the reminder email);
- "cancelled by the salon", when an admin cancels an upcoming booking.

Each notification carries `data.url = /bookings/<id>`, which the app opens when it is tapped. Tokens that Expo reports
as `DeviceNotRegistered` are deleted. A failed push is logged and never undoes the action that caused it.
