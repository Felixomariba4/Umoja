import { createHmac, timingSafeEqual } from "node:crypto";
import { CheckoutRequest, CheckoutResult, PaymentProvider } from "./provider.js";

export class PaystackProvider implements PaymentProvider {
  constructor(private kenyaVerified: boolean, private secretKey: string, private webhookSecret: string) {}

  async initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.kenyaVerified || !this.secretKey) {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Paystack Kenya live checkout is unavailable until Kenya/KES support and this business flow are verified and credentials are configured.",
      };
    }
    // Provider is deliberately not called until launch verification is complete.
    return {
      status: "blocked",
      reference: request.reference,
      message: "Paystack Kenya is configured but this MVP does not advertise or execute unverified live payments.",
    };
  }

  verifyWebhook(rawBody: string, signature: string | undefined) {
    if (!this.webhookSecret || !signature) return { valid: false };
    const digest = createHmac("sha512", this.webhookSecret).update(rawBody).digest("hex");
    const supplied = Buffer.from(signature);
    const expected = Buffer.from(digest);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return { valid: false };
    try {
      const event = JSON.parse(rawBody) as any;
      if (event.event !== "charge.success") return { valid: true, eventId: event.data?.id?.toString() };
      return { valid: true, eventId: event.data?.id?.toString(), paidReference: event.data?.reference };
    } catch {
      return { valid: false };
    }
  }
}
