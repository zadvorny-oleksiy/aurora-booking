import "server-only";

import { Resend } from "resend";

import { isReservedAddress } from "@/lib/email-address";
import type { EmailContent } from "@/lib/email-templates";

/**
 * Sends an email.
 * - RESEND_API_KEY set → Resend (production).
 * - otherwise MAILPIT_URL set → the local Mailpit inbox from `supabase start` (development and e2e tests).
 * - otherwise → logged to the server console (development without any mail setup).
 */
export async function sendEmail(to: string, content: EmailContent) {
  const from = process.env.EMAIL_FROM || "Aurora Studio <onboarding@resend.dev>";
  const resendKey = process.env.RESEND_API_KEY;
  const mailpitUrl = process.env.MAILPIT_URL;

  if (resendKey) {
    if (isReservedAddress(to)) {
      // Demo bookings and test visitors use addresses that can never receive mail (RFC 2606).
      // Sending to them only produces bounces, which hurt the sender's reputation.
      console.info("[email] skipped reserved address:", content.subject);
      return;
    }
    const { error } = await new Resend(resendKey).emails.send({ from, to, ...content });
    if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
    return;
  }

  if (mailpitUrl) {
    const { name, email } = parseAddress(from);
    const response = await fetch(`${mailpitUrl.replace(/\/$/, "")}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: email, Name: name },
        To: [{ Email: to }],
        Subject: content.subject,
        HTML: content.html,
        Text: content.text,
      }),
    });
    if (!response.ok) throw new Error(`Mailpit: HTTP ${response.status}`);
    return;
  }

  if (process.env.NODE_ENV === "production") {
    console.error("[email] RESEND_API_KEY is not set; email not sent:", content.subject);
    return;
  }
  console.info(`[email:dev] To: ${to}\nSubject: ${content.subject}\n\n${content.text}`);
}

/** "Aurora Studio <bookings@example.com>" → { name, email } */
function parseAddress(address: string) {
  const match = /^(.*)<(.+)>$/.exec(address.trim());
  return match ? { name: match[1].trim(), email: match[2].trim() } : { name: "", email: address };
}
