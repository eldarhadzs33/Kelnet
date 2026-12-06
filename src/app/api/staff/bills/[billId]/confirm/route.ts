import { parseBody, parseId, staffRoute } from "@/server/http/handler";
import { confirmPayment } from "@/server/services/billing.service";
import { confirmPaymentSchema } from "@/features/service-requests/schemas";

/** Waiter confirms physical payment → bill PAID, visit closed, table released (one transaction). */
export const POST = staffRoute<{ billId: string }>({ area: "waiter" }, async ({ req, ctx, params }) =>
  confirmPayment(ctx, parseId(params.billId, "Račun"), await parseBody(req, confirmPaymentSchema)),
);
