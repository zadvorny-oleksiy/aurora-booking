// Connects the Telegram bot to the deployed site: registers the webhook (with its secret) and the
// command menu. Run once after creating the bot with @BotFather, and again if the site URL changes:
//
//   npm run telegram:setup -- https://your-site.vercel.app
//
// Reads TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET from .env.local. The same two values (and
// TELEGRAM_BOT_USERNAME) must be set in the hosting environment (Vercel → Settings → Environment Variables).

const siteUrl = (process.argv[2] ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

if (!/^https:\/\//.test(siteUrl))
  fail("Pass the public https URL of the site, e.g. https://example.vercel.app");
if (!token) fail("TELEGRAM_BOT_TOKEN is not set in .env.local");
if (!secret || !/^[A-Za-z0-9_-]{16,256}$/.test(secret)) {
  fail("TELEGRAM_WEBHOOK_SECRET must be 16–256 characters: letters, digits, _ or -");
}

async function call(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json();
  if (!body.ok) fail(`${method}: ${body.description}`);
  return body.result;
}

const me = await call("getMe", {});
await call("setWebhook", {
  url: `${siteUrl}/api/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "callback_query"],
  drop_pending_updates: true,
});
await call("setMyCommands", {
  commands: [
    { command: "book", description: "Make a booking" },
    { command: "mybookings", description: "Your upcoming bookings" },
    { command: "stop", description: "Stop the current booking" },
  ],
});
await call("setMyDescription", {
  description:
    "Book a hair, nail or brow appointment at Aurora Studio. Portfolio demo: a fictional salon, no real appointments.",
});
// Ukrainian-language Telegram apps see these instead (the bot answers them in Ukrainian too).
await call("setMyCommands", {
  language_code: "uk",
  commands: [
    { command: "book", description: "Записатися" },
    { command: "mybookings", description: "Ваші майбутні записи" },
    { command: "stop", description: "Зупинити поточний запис" },
  ],
});
await call("setMyDescription", {
  language_code: "uk",
  description:
    "Запис на стрижку, манікюр чи брови в Aurora Studio. Демо для портфоліо: вигаданий салон, справжніх записів немає.",
});

console.log(`Webhook set for @${me.username} → ${siteUrl}/api/telegram/webhook`);
console.log(
  `Set TELEGRAM_BOT_USERNAME=${me.username} in the hosting environment if you have not yet.`,
);

function fail(message) {
  console.error(message);
  process.exit(1);
}
