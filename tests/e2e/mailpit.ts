import { expect } from "@playwright/test";

/** Local Mailpit inbox from `supabase start`. The app sends email there when RESEND_API_KEY is unset. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitMessage = { ID: string; Subject: string; To: { Address: string }[] };

/** Waits for an email to `to` whose subject matches, and returns its plain-text body. */
export async function waitForEmail(to: string, subject: RegExp) {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const { messages } = (await response.json()) as { messages: MailpitMessage[] };
        found = messages.find((m) => subject.test(m.Subject));
        return Boolean(found);
      },
      { timeout: 15_000, message: `email to ${to} matching ${subject}` },
    )
    .toBe(true);

  const message = await fetch(`${MAILPIT_URL}/api/v1/message/${found!.ID}`);
  const { Text } = (await message.json()) as { Text: string };
  return Text;
}
