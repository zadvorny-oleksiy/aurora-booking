import { Field, TextareaField } from "@/components/admin/field";

export function StaffFields({
  staff,
}: {
  staff?: { name: string; bio: string | null; is_active: boolean };
}) {
  return (
    <>
      <Field id="name" name="name" label="Name" required defaultValue={staff?.name} />
      <TextareaField id="bio" name="bio" label="Short bio" defaultValue={staff?.bio ?? ""} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={staff?.is_active ?? true}
          className="size-4 accent-primary"
        />
        Active (can be booked)
      </label>
    </>
  );
}
