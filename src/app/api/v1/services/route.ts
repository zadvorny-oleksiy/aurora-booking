import { getServices } from "@/server/catalog";
import { handle, ok, requestT } from "@/server/api/http";

/** Active services, in the requested language. */
export const GET = handle("services", async (request: Request) => {
  const { locale } = requestT(request);
  return ok({ services: await getServices(locale) });
});
