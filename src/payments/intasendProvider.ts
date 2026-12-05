import { timingSafeEqual } from "node:crypto";
import { formatMinorToDecimal, parseDecimalToMinor } from "./amountUtils.js";
import { CheckoutRequest, CheckoutResult } from "./provider.js";

export interface IntaSendWebhookResult {
  valid: boolean;
  eventId?: string;
  eventType?: "charge.success" | "charge.failed" | "ignored";
  reference?: string;
  amountMinor?: number;
  currency?: string;
}

/** IntaSend KES/USD checkout & webhook adapter supporting Kenyan individuals and freelancers without corporate registration. */
export class IntaSendProvider {
  private readonly apiBase = "https://api.intasend.com/api/v1";

  constructor(
    private readonly publicKey: string,
    private readonly secretKey: string,
    private readonly webhookChallenge: string,
  ) {}

  get isConfigured(): boolean {
    return Boolean(this.publicKey && this.secretKey);
  }

  get mode(): "live" | "sandbox" | "unconfigured" {
    if (!this.isConfigured) return "unconfigured";
    return this.publicKey.includes("_live_") ? "live" : "sandbox";
  }

  async initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.isConfigured) {
      return {
        status: "blocked",
        reference: request.reference,
        message: "IntaSend checkout is unavailable until INTASEND_PUBLIC_KEY and INTASEND_SECRET_KEY are configured.",
      };
    }

    const payload: Record<string, unknown> = {
      amount: Number(formatMinorToDecimal(request.amountMinor)),
      currency: request.currency,
      email: request.email,
      api_ref: request.reference,
      unique_api_ref: true,
      channel: "WEBSITE",
    };
    if (request.phoneNumber) payload.phone_number = request.phoneNumber;
    if (request.walletId) payload.wallet_id = request.walletId;
    if (request.returnUrl) payload.redirect_url = request.returnUrl;

    try {
      const response = await fetch(`${this.apiBase}/checkout/`, {
        method: "POST",
        headers: {
          "X-IntaSend-Public-API-Key": this.publicKey,
          Authorization: `Bearer ${this.secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        url?: string;
        detail?: string;
        errors?: Array<{ detail?: string }>;
      };
      if (!response.ok || !body.url) {
        return {
          status: "blocked",
          reference: request.reference,
          message: body.detail || body.errors?.[0]?.detail || "IntaSend could not initialize checkout.",
        };
      }
      return {
        status: "ready",
        reference: request.reference,
        providerOrderId: body.id,
        authorizationUrl: body.url,
        message: "IntaSend checkout initialized.",
      };
    } catch {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Could not reach IntaSend checkout right now.",
      };
    }
  }

  verifyWebhook(rawBody: string): IntaSendWebhookResult {
    if (!this.webhookChallenge) return { valid: false };
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { valid: false };
    }

    const suppliedChallenge = typeof payload.challenge === "string" ? payload.challenge : "";
    const expectedBuf = Buffer.from(this.webhookChallenge, "utf8");
    const suppliedBuf = Buffer.from(suppliedChallenge, "utf8");
    if (expectedBuf.length !== suppliedBuf.length || !timingSafeEqual(expectedBuf, suppliedBuf)) {
      return { valid: false };
    }

    const state = String(payload.state ?? "").toUpperCase();
    const invoiceId = String(payload.invoice_id ?? "");
    const eventType = state === "COMPLETE"
      ? "charge.success"
      : state === "FAILED"
        ? "charge.failed"
        : "ignored";

    return {
      valid: true,
      eventId: invoiceId ? `intasend:${invoiceId}:${state}` : undefined,
      eventType,
      reference: typeof payload.api_ref === "string" ? payload.api_ref : undefined,
      amountMinor: parseDecimalToMinor(payload.value) ?? undefined,
      currency: typeof payload.currency === "string" ? payload.currency.toUpperCase() : undefined,
    };
  }
}
