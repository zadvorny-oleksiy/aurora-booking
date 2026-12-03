import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { requireAdminArea } from "@/server/admin";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const context = await requireAdminArea();
  const { data: staff, error } = await context.supabase
    .from("staff")
    .select("id, name, bio, is_active, staff_services(services(name))")
    .order("name");
  if (error) throw error;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Staff</h1>
        {context.canWrite && (
          <Link href="/admin/staff/new" className={buttonVariants({ size: "lg" })}>
            New specialist
          </Link>
        )}
      </div>
      <ul className="divide-y rounded-lg border">
        {staff.map((member) => (
          <li key={member.id}>
            <Link
              href={`/admin/staff/${member.id}`}
              className="grid gap-1 p-4 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="font-medium">
                {member.name}
                {!member.is_active && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">(inactive)</span>
                )}
              </span>
              <span className="text-sm text-muted-foreground">
                {member.staff_services.map((s) => s.services.name).join(", ") || "No services"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
