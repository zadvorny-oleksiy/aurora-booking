import { ActionForm } from "@/components/admin/action-form";
import { titleIn } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { requireAdminArea } from "@/server/admin";

import { createService } from "../actions";
import { ServiceFields } from "../service-fields";

export const generateMetadata = titleIn((t) => t.admin.services.new);

export default async function NewServicePage() {
  const context = await requireAdminArea();
  const { t } = await getT();
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">{t.admin.services.new}</h1>
      <ActionForm
        action={createService}
        submitLabel={t.admin.services.create}
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <ServiceFields />
      </ActionForm>
    </>
  );
}
