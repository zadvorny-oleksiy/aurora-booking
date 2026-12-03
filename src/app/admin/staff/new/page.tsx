import { ActionForm } from "@/components/admin/action-form";
import { requireAdminArea } from "@/server/admin";

import { createStaff } from "../actions";
import { StaffFields } from "../staff-fields";

export const metadata = { title: "New specialist" };

export default async function NewStaffPage() {
  const context = await requireAdminArea();
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">New specialist</h1>
        <p className="text-muted-foreground">
          After creating, choose their services and working hours.
        </p>
      </div>
      <ActionForm
        action={createStaff}
        submitLabel="Create specialist"
        readOnly={!context.canWrite}
        className="max-w-xl"
      >
        <StaffFields />
      </ActionForm>
    </>
  );
}
