import { z } from "zod";

import { getStaffForService } from "@/server/catalog";
import { fail, handle, ok, requestT } from "@/server/api/http";

/** Active staff members who perform a service: `?serviceId=<uuid>`. */
export const GET = handle("staff", async (request: Request) => {
  const { locale } = requestT(request);
  const serviceId = z.uuid().safeParse(new URL(request.url).searchParams.get("serviceId"));
  if (!serviceId.success) return fail("bad_request", "serviceId must be a UUID.");
  return ok({ staff: await getStaffForService(serviceId.data, locale) });
});
