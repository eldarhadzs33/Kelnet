import { parseBody, publicRoute } from "@/server/http/handler";
import { requireCustomer } from "@/server/services/customer-session.service";
import { requestBill } from "@/server/services/service-request.service";
import { billRequestSchema } from "@/features/service-requests/schemas";
import { readCustomerToken } from "@/server/customer-cookie";

export const POST = publicRoute<{ slug: string }>(async ({ req, params }) => {
  const customer = await requireCustomer(params.slug, readCustomerToken(req, params.slug));
  return requestBill(customer, await parseBody(req, billRequestSchema));
});
