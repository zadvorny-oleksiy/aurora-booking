import { Field, TextareaField } from "@/components/admin/field";
import { getT } from "@/i18n/server";

export async function StaffFields({
  staff,
}: {
  staff?: { name: string; bio: string | null; bio_uk: string | null; is_active: boolean };
}) {
  const { t } = await getT();
  const ts = t.admin.staff;
  return (
    <>
      <Field id="name" name="name" label={ts.name} required defaultValue={staff?.name} />
      <TextareaField id="bio" name="bio" label={ts.bio} defaultValue={staff?.bio ?? ""} />
      <TextareaField
        id="bioUk"
        name="bioUk"
        lang="uk"
        label={ts.bioUk}
        defaultValue={staff?.bio_uk ?? ""}
      />
      <p className="-mt-2 text-sm text-muted-foreground">{t.admin.services.translationHint}</p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={staff?.is_active ?? true}
          className="size-4 accent-primary"
        />
        {ts.active}
      </label>
    </>
  );
}
