import { ActionForm } from "@/components/admin/action-form";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { requireAdminArea } from "@/server/admin";

import { createStaff } from "../actions";
import { StaffFields } from "../staff-fields";

export const generateMetadata = titleIn((t) => t.admin.staff.new);

export default async function NewStaffPage() {
  const context = await requireAdminArea();
  const { t } = await getT();
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t.admin.staff.new}</h1>
        <p className="text-muted-foreground">{t.admin.staff.newIntro}</p>
      </div>
      <ActionForm
        action={createStaff}
        submitLabel={t.admin.staff.create}
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <StaffFields />
      </ActionForm>
    </>
  );
}
