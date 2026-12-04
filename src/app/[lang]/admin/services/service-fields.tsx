import { Field, TextareaField } from "@/components/admin/field";
import { getT } from "@/i18n/server";

type ServiceValues = {
  name: string;
  name_uk: string | null;
  description: string | null;
  description_uk: string | null;
  duration_min: number;
  price_cents: number;
  is_active: boolean;
};

/** Form fields shared by "new service" and "edit service". */
export async function ServiceFields({ service }: { service?: ServiceValues }) {
  const { t } = await getT();
  const ts = t.admin.services;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" name="name" label={ts.name} required defaultValue={service?.name} />
        <Field
          id="nameUk"
          name="nameUk"
          lang="uk"
          label={ts.nameUk}
          defaultValue={service?.name_uk ?? ""}
        />
      </div>
      <TextareaField
        id="description"
        name="description"
        label={ts.description}
        defaultValue={service?.description ?? ""}
      />
      <TextareaField
        id="descriptionUk"
        name="descriptionUk"
        lang="uk"
        label={ts.descriptionUk}
        defaultValue={service?.description_uk ?? ""}
      />
      <p className="-mt-2 text-sm text-muted-foreground">{ts.translationHint}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="durationMin"
          name="durationMin"
          type="number"
          inputMode="numeric"
          min={5}
          max={480}
          step={5}
          label={ts.duration}
          required
          defaultValue={service?.duration_min ?? 60}
        />
        <Field
          id="price"
          name="price"
          inputMode="decimal"
          label={ts.price}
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
        {ts.active}
      </label>
    </>
  );
}
