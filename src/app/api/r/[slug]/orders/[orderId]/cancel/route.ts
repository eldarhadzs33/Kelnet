import { parseId, publicRoute } from "@/server/http/handler";
import { requireCustomer } from "@/server/services/customer-session.service";
import { cancelCustomerOrder } from "@/server/services/order.service";
import { readCustomerToken } from "@/server/customer-cookie";

export const POST = publicRoute<{ slug: string; orderId: string }>(async ({ req, params }) => {
  const customer = await requireCustomer(params.slug, readCustomerToken(req, params.slug));
  return cancelCustomerOrder(customer, parseId(params.orderId, "Narudžba"));
});
