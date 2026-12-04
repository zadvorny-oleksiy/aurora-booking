import { io } from "next/cache";
import Link from "@/components/locale-link";
import { Suspense } from "react";
import { z } from "zod";

import { bookableDate, DateNav } from "@/components/date-nav";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getSalonTimeZone } from "@/lib/env";
import { formatDate, formatDuration, formatPrice, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { staffChoiceSchema } from "@/lib/validation/booking";
import { zonedDate } from "@/lib/zoned-time";
import { getAvailability } from "@/server/availability";
import { getServices, getStaffForService, type Service, type StaffMember } from "@/server/catalog";
import { getPaymentProvider } from "@/server/payments";
import { createClient } from "@/server/supabase";

import { BookingForm } from "./booking-form";
import { StepIndicator } from "./step-indicator";

export const generateMetadata = titleIn((t) => t.book.title);

const searchParamsSchema = z.object({
  service: z.uuid().optional().catch(undefined),
  staff: staffChoiceSchema.optional().catch(undefined),
  date: z.iso.date().optional().catch(undefined),
});

const cardClass =
  "grid gap-1 rounded-lg border p-4 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function BookPage({ searchParams }: PageProps<"/[lang]/book">) {
  const { t } = await getT();
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t.book.title}</h1>
      <Suspense fallback={<p className="text-muted-foreground">{t.common.loading}</p>}>
        <BookingSteps searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function BookingSteps({ searchParams }: Pick<PageProps<"/[lang]/book">, "searchParams">) {
  const params = searchParamsSchema.parse(await searchParams);
  const { locale } = await getT();
  const services = await getServices(locale);

  const service = services.find((s) => s.id === params.service);
  if (!service) return <ServiceStep services={services} />;

  const staff = await getStaffForService(service.id, locale);
  const staffChoice =
    params.staff === "any" || staff.some((s) => s.id === params.staff) ? params.staff : undefined;
  if (!staffChoice) return <StaffStep service={service} staff={staff} />;

  return (
    <TimeStep
      service={service}
      staff={staff}
      staffChoice={staffChoice}
      requestedDate={params.date}
    />
  );
}

async function ServiceStep({ services }: { services: Service[] }) {
  const { locale, t } = await getT();
  return (
    <section className="grid gap-6" aria-labelledby="step-title">
      <StepIndicator current={1} />
      <h2 id="step-title" className="text-xl font-semibold">
        {t.book.chooseService}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <li key={s.id}>
            <Link href={`/book?service=${s.id}`} className={cn(cardClass, "h-full")}>
              <span className="flex items-baseline justify-between gap-4">
                <span className="font-medium">{s.name}</span>
                <span className="font-medium tabular-nums">
                  {formatPrice(s.priceCents, locale)}
                </span>
              </span>
              <span className="text-sm text-muted-foreground">
                {formatDuration(s.durationMin, locale)}
              </span>
              {s.description && <span className="text-sm">{s.description}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function StaffStep({ service, staff }: { service: Service; staff: StaffMember[] }) {
  const { locale, t } = await getT();
  const href = (staffId: string) => `/book?service=${service.id}&staff=${staffId}`;

  return (
    <section className="grid gap-6" aria-labelledby="step-title">
      <StepIndicator current={2} />
      <div className="grid gap-1">
        <h2 id="step-title" className="text-xl font-semibold">
          {t.book.chooseSpecialist}
        </h2>
        <p className="text-muted-foreground">
          {service.name} · {formatDuration(service.durationMin, locale)} ·{" "}
          <Link href="/book" className="underline underline-offset-4">
            {t.book.changeService}
          </Link>
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        <li>
          <Link href={href("any")} className={cn(cardClass, "h-full")}>
            <span className="font-medium">{t.book.anySpecialist}</span>
            <span className="text-sm text-muted-foreground">{t.book.anySpecialistHint}</span>
          </Link>
        </li>
        {staff.map((member) => (
          <li key={member.id}>
            <Link href={href(member.id)} className={cn(cardClass, "h-full")}>
              <span className="font-medium">{member.name}</span>
              {member.bio && <span className="text-sm text-muted-foreground">{member.bio}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function TimeStep({
  service,
  staff,
  staffChoice,
  requestedDate,
}: {
  service: Service;
  staff: StaffMember[];
  staffChoice: string;
  requestedDate: string | undefined;
}) {
  // "Today" must be computed per request, not frozen into the prerendered page.
  await io();
  const { locale, t } = await getT();
  const timeZone = getSalonTimeZone();
  const today = zonedDate(new Date(), timeZone);
  const { date, lastDay } = bookableDate(requestedDate, today);

  const base = `/book?service=${service.id}&staff=${staffChoice}`;
  const staffName =
    staffChoice === "any" ? t.book.anySpecialist : staff.find((s) => s.id === staffChoice)?.name;

  const [slots, prefill] = await Promise.all([
    getAvailability({
      serviceId: service.id,
      staffId: staffChoice === "any" ? null : staffChoice,
      date,
    }),
    getPrefill(),
  ]);

  const staffNames = new Map(staff.map((s) => [s.id, s.name]));

  return (
    <section className="grid gap-6" aria-labelledby="step-title">
      <StepIndicator current={3} />
      <div className="grid gap-1">
        <h2 id="step-title" className="text-xl font-semibold">
          {t.book.chooseDateTime}
        </h2>
        <p className="text-muted-foreground">
          {service.name} · {formatDuration(service.durationMin, locale)} ·{" "}
          {formatPrice(service.priceCents, locale)} · {staffName} ·{" "}
          <Link href={`/book?service=${service.id}`} className="underline underline-offset-4">
            {t.book.changeSpecialist}
          </Link>
        </p>
      </div>

      <DateNav today={today} lastDay={lastDay} date={date} href={(d) => `${base}&date=${d}`} />

      <BookingForm
        key={date}
        serviceId={service.id}
        staffId={staffChoice}
        slots={slots.map((slot) => ({
          start: slot.start,
          label: formatTime(slot.start, timeZone, locale),
          hint:
            staffChoice === "any"
              ? t.common.freeStaff(slot.staffIds.map((id) => staffNames.get(id) ?? "").join(", "))
              : undefined,
        }))}
        prefill={prefill}
        onlinePayments={getPaymentProvider() !== null}
        texts={{
          noFreeTimes: t.common.noFreeTimes(formatDate(date, { locale })),
          freeTimes: t.common.freeTimesOn(formatDate(date, { locale })),
          yourDetails: t.book.yourDetails,
          fullName: t.book.fullName,
          email: t.book.email,
          emailHint: t.book.emailHint,
          phone: t.book.phone,
          payment: t.book.payment,
          payOnSite: t.book.payOnSite,
          payOnSiteHint: t.book.payOnSiteHint,
          payOnline: t.book.payOnline,
          payOnlineHint: t.book.payOnlineHint,
          confirm: t.book.confirm,
          confirming: t.book.confirming,
        }}
      />
      <p className="text-sm text-muted-foreground">{t.common.timesInSalonZone(timeZone)}</p>
    </section>
  );
}

/** Signed-in customers get their name and email filled in. */
async function getPrefill() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return {};

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", auth.claims.sub)
    .maybeSingle();

  return { customerName: profile?.full_name ?? undefined, customerEmail: auth.claims.email };
}
