import { ActionForm } from "@/components/admin/action-form";
import { requireAdminArea } from "@/server/admin";

import { createService } from "../actions";
import { ServiceFields } from "../service-fields";

export const metadata = { title: "New service" };

export default async function NewServicePage() {
  const context = await requireAdminArea();
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">New service</h1>
      <ActionForm
        action={createService}
        submitLabel="Create service"
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <ServiceFields />
      </ActionForm>
    </>
  );
}
