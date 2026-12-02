import { Button } from "@/components/ui/button";

// Placeholder home page for Stage 0. The real landing page (services list, "Book now") comes in Stage 3.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
        Portfolio demo — not a real business
      </p>
      <h1 className="text-4xl font-semibold tracking-tight">Aurora Studio</h1>
      <p className="text-lg text-muted-foreground">
        Online booking for a fictional beauty salon. Pick a service, a specialist and a free time
        slot.
      </p>
      <div>
        <Button size="lg" disabled>
          Book now (coming soon)
        </Button>
      </div>
    </main>
  );
}
