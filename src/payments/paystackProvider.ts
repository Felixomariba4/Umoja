import { createHmac, timingSafeEqual } from "node:crypto";
import { CheckoutRequest, CheckoutResult, PaymentProvider, SubaccountVerificationResult } from "./provider.js";

export class PaystackProvider implements PaymentProvider {
  constructor(private kenyaVerified: boolean, private secretKey: string, private webhookSecret: string) {}

  async verifySubaccount(subaccountCode: string): Promise<SubaccountVerificationResult> {
    const normalized = subaccountCode.trim();
    if (!/^ACCT_[a-zA-Z0-9]+$/.test(normalized)) {
      return {
        ok: false,
        status: "failed",
        message: "Enter a valid Paystack subaccount code starting with ACCT_.",
      };
    }

    if (!this.secretKey) {
      return {
        ok: true,
        status: "pending_api_check",
        message: "Saved for onboarding preview. Configure PAYSTACK_SECRET_KEY to verify directly with Paystack.",
      };
    }

    try {
      const response = await fetch(`https://api.paystack.co/subaccount/${encodeURIComponent(normalized)}`, {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      });
      const body = (await response.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: { active?: boolean; business_name?: string; settlement_bank?: string };
      };
      if (!response.ok || !body.status || !body.data) {
        return {
          ok: false,
          status: "failed",
          message: body.message || "Paystack could not verify that subaccount code.",
        };
      }
      if (body.data.active === false) {
        return {
          ok: false,
          status: "failed",
          message: "This Paystack subaccount is inactive. Enable it in Paystack first.",
        };
      }
      return {
        ok: true,
        status: "verified",
        businessName: body.data.business_name,
        settlementBank: body.data.settlement_bank,
        message: "Paystack subaccount verified.",
      };
    } catch {
      return {
        ok: false,
        status: "failed",
        message: "Could not reach Paystack to verify the subaccount right now.",
      };
    }
  }

  async initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.kenyaVerified || !this.secretKey) {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Paystack Kenya live checkout is unavailable until Kenya/KES support and this business flow are verified and credentials are configured.",
      };
    }
    if (!request.subaccountCode || !/^ACCT_[a-zA-Z0-9]+$/.test(request.subaccountCode)) {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Organizer Paystack subaccount is not linked and verified yet.",
      };
    }

    try {
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: request.email,
          amount: request.amountMinor,
          currency: request.currency,
          reference: request.reference,
          subaccount: request.subaccountCode,
          bearer: "subaccount",
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string };
      };
      if (!response.ok || !body.status || !body.data?.authorization_url) {
        return {
          status: "blocked",
          reference: request.reference,
          message: body.message || "Paystack could not initialize checkout.",
        };
      }
      return {
        status: "ready",
        reference: request.reference,
        authorizationUrl: body.data.authorization_url,
        message: "Checkout initialized.",
      };
    } catch {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Could not reach Paystack checkout right now.",
      };
    }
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
