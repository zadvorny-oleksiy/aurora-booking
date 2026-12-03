import { Field, TextareaField } from "@/components/admin/field";

type ServiceValues = {
  name: string;
  description: string | null;
  duration_min: number;
  price_cents: number;
  is_active: boolean;
};

/** Form fields shared by "new service" and "edit service". */
export function ServiceFields({ service }: { service?: ServiceValues }) {
  return (
    <>
      <Field id="name" name="name" label="Name" required defaultValue={service?.name} />
      <TextareaField
        id="description"
        name="description"
        label="Description"
        defaultValue={service?.description ?? ""}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="durationMin"
          name="durationMin"
          type="number"
          inputMode="numeric"
          min={5}
          max={480}
          step={5}
          label="Duration (minutes)"
          required
          defaultValue={service?.duration_min ?? 60}
        />
        <Field
          id="price"
          name="price"
          inputMode="decimal"
          label="Price (EUR)"
          required
          defaultValue={service ? (service.price_cents / 100).toFixed(2) : ""}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={service?.is_active ?? true}
          className="size-4 accent-primary"
        />
        Active (shown to customers)
      </label>
    </>
  );
}
