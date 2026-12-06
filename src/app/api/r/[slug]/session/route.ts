import { publicRoute } from "@/server/http/handler";
import { getCustomerState } from "@/server/services/customer-session.service";
import { readCustomerToken } from "@/server/customer-cookie";

/** Live state of the customer's table visit (orders, bill, open requests). Polled. */
export const GET = publicRoute<{ slug: string }>(async ({ req, params }) =>
  getCustomerState(params.slug, readCustomerToken(req, params.slug)),
);
