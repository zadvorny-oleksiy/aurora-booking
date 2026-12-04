import Link from "@/components/locale-link";

import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { formatDuration, formatPrice } from "@/lib/format";
import { getServices } from "@/server/catalog";
import { telegramConfig } from "@/server/telegram/api";

export default async function Home() {
  const { locale, t } = await getT();
  const services = await getServices(locale);
  const telegram = telegramConfig();

  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-12 px-4 py-12 sm:px-6 sm:py-16">
      <section className="grid gap-6">
        <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
          {t.home.eyebrow}
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Aurora Studio</h1>
        <p className="max-w-xl text-lg text-muted-foreground">{t.home.intro}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/book" className={buttonVariants({ size: "lg", className: "h-11 px-6" })}>
            {t.home.bookNow}
          </Link>
          {telegram && (
            <a
              href={`https://t.me/${telegram.username}`}
              className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 px-6" })}
            >
              {t.home.bookInTelegram}
            </a>
          )}
        </div>
      </section>

      <section className="grid gap-4" aria-labelledby="services-title">
        <h2 id="services-title" className="text-2xl font-semibold tracking-tight">
          {t.home.services}
        </h2>
        <ul className="divide-y rounded-lg border">
          {services.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4"
            >
              <div className="grid gap-1">
                <span className="font-medium">{s.name}</span>
                <span className="text-sm text-muted-foreground">
                  {formatDuration(s.durationMin, locale)} · {formatPrice(s.priceCents, locale)}
                </span>
              </div>
              <Link
                href={`/book?service=${s.id}`}
                className={buttonVariants({ variant: "outline" })}
                aria-label={t.home.bookService(s.name)}
              >
                {t.home.book}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
