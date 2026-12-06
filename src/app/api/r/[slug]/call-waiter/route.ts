import { parseBody, publicRoute } from "@/server/http/handler";
import { requireCustomer } from "@/server/services/customer-session.service";
import { callWaiter } from "@/server/services/service-request.service";
import { callWaiterSchema } from "@/features/service-requests/schemas";
import { readCustomerToken } from "@/server/customer-cookie";

export const POST = publicRoute<{ slug: string }>(async ({ req, params }) => {
  const customer = await requireCustomer(params.slug, readCustomerToken(req, params.slug));
  return callWaiter(customer, await parseBody(req, callWaiterSchema));
});
