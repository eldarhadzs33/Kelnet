import { parseBody, publicRoute } from "@/server/http/handler";
import { requireCustomer } from "@/server/services/customer-session.service";
import { submitCustomerOrder } from "@/server/services/order.service";
import { submitOrderSchema } from "@/features/orders/schemas";
import { readCustomerToken } from "@/server/customer-cookie";

/** Submit an order. Requires a valid table session; prices are computed on the server. */
export const POST = publicRoute<{ slug: string }>(async ({ req, params }) => {
  const customer = await requireCustomer(params.slug, readCustomerToken(req, params.slug));
  const body = await parseBody(req, submitOrderSchema);
  return submitCustomerOrder(customer, body);
});
