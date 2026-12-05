import { formatMinorToDecimal, parseDecimalToMinor } from "./amountUtils.js";
import { CheckoutRequest, CheckoutResult } from "./provider.js";

export interface PayPalCaptureResult {
  ok: boolean;
  status: "completed" | "pending" | "failed";
  reference?: string;
  amountMinor?: number;
  currency?: string;
  captureId?: string;
  message: string;
}

export interface PayPalWebhookResult {
  valid: boolean;
  eventId?: string;
  eventType?: "charge.success" | "charge.failed" | "ignored";
  reference?: string;
  amountMinor?: number;
  currency?: string;
}

/** PayPal REST Orders v2 adapter for international and diaspora USD contributions. */
export class PayPalProvider {
  private readonly baseUrl: string;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly webhookId: string,
    envMode: "sandbox" | "live" = "sandbox",
  ) {
    this.baseUrl = envMode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  }

  get isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  get mode(): "live" | "sandbox" | "unconfigured" {
    if (!this.isConfigured) return "unconfigured";
    return this.baseUrl.includes("sandbox") ? "sandbox" : "live";
  }

  private async getAccessToken(): Promise<string | null> {
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
    const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!response.ok) return null;
    const body = (await response.json().catch(() => ({}))) as { access_token?: string };
    return body.access_token ?? null;
  }

  async initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.isConfigured) {
      return {
        status: "blocked",
        reference: request.reference,
        message: "PayPal USD checkout is unavailable until PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are configured.",
      };
    }
    if (request.currency !== "USD") {
      return {
        status: "blocked",
        reference: request.reference,
        message: "PayPal Kenya accounts settle in USD. Switch the contribution currency to USD to pay with PayPal.",
      };
    }

    try {
      const token = await this.getAccessToken();
      if (!token) {
        return { status: "blocked", reference: request.reference, message: "Could not authenticate with PayPal." };
      }

      const purchaseUnit: Record<string, unknown> = {
        reference_id: request.reference,
        custom_id: request.reference,
        amount: {
          currency_code: "USD",
          value: formatMinorToDecimal(request.amountMinor),
        },
      };
      if (request.paypalEmail) {
        purchaseUnit.payee = { email_address: request.paypalEmail };
      }

      const response = await fetch(`${this.baseUrl}/v2/checkout/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [purchaseUnit],
          application_context: {
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            ...(request.returnUrl ? { return_url: request.returnUrl } : {}),
            ...(request.cancelUrl ? { cancel_url: request.cancelUrl } : {}),
          },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        links?: Array<{ rel?: string; href?: string }>;
      };
      const approveUrl = body.links?.find((link) => link.rel === "approve" || link.rel === "payer-action")?.href;
      if (!response.ok || !body.id || !approveUrl) {
        return {
          status: "blocked",
          reference: request.reference,
          message: body.message || "PayPal could not create a checkout order.",
        };
      }
      return {
        status: "ready",
        reference: request.reference,
        providerOrderId: body.id,
        authorizationUrl: approveUrl,
        message: "PayPal USD checkout initialized.",
      };
    } catch {
      return {
        status: "blocked",
        reference: request.reference,
        message: "Could not reach PayPal right now.",
      };
    }
  }

  async captureOrder(orderId: string): Promise<PayPalCaptureResult> {
    if (!this.isConfigured) {
      return { ok: false, status: "failed", message: "PayPal is not configured." };
    }
    try {
      const token = await this.getAccessToken();
      if (!token) return { ok: false, status: "failed", message: "Could not authenticate with PayPal." };

      const response = await fetch(`${this.baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
      });
      const body = (await response.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        purchase_units?: Array<{
          reference_id?: string;
          custom_id?: string;
          payments?: {
            captures?: Array<{
              id?: string;
              status?: string;
              custom_id?: string;
              amount?: { currency_code?: string; value?: string };
            }>;
          };
        }>;
      };
      const unit = body.purchase_units?.[0];
      const capture = unit?.payments?.captures?.[0];
      const captureOk = response.ok && body.status === "COMPLETED" && (!capture || capture.status === "COMPLETED");
      if (!captureOk) {
        return {
          ok: false,
          status: "failed",
          message: body.message || "PayPal payment was not completed.",
        };
      }
      return {
        ok: true,
        status: "completed",
        reference: capture?.custom_id || unit?.custom_id || unit?.reference_id,
        amountMinor: parseDecimalToMinor(capture?.amount?.value) ?? undefined,
        currency: capture?.amount?.currency_code?.toUpperCase(),
        captureId: capture?.id || orderId,
        message: "PayPal payment captured and verified.",
      };
    } catch {
      return { ok: false, status: "failed", message: "Could not capture PayPal order right now." };
    }
  }

  async verifyWebhook(
    headers: Record<string, string | undefined>,
    rawBody: string,
  ): Promise<PayPalWebhookResult> {
    if (!this.isConfigured || !this.webhookId) return { valid: false };
    const authAlgo = headers["paypal-auth-algo"];
    const certUrl = headers["paypal-cert-url"];
    const transmissionId = headers["paypal-transmission-id"];
    const transmissionSig = headers["paypal-transmission-sig"];
    const transmissionTime = headers["paypal-transmission-time"];
    if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
      return { valid: false };
    }

    let event: {
      id?: string;
      event_type?: string;
      resource?: {
        id?: string;
        custom_id?: string;
        amount?: { value?: string; currency_code?: string };
      };
    };
    try {
      event = JSON.parse(rawBody);
    } catch {
      return { valid: false };
    }

    try {
      const token = await this.getAccessToken();
      if (!token) return { valid: false };
      const verifyResponse = await fetch(`${this.baseUrl}/v1/notifications/verify-webhook-signature`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: this.webhookId,
          webhook_event: event,
        }),
      });
      const verifyBody = (await verifyResponse.json().catch(() => ({}))) as { verification_status?: string };
      if (!verifyResponse.ok || verifyBody.verification_status !== "SUCCESS") {
        return { valid: false };
      }

      const type = String(event.event_type ?? "");
      const eventType = type === "PAYMENT.CAPTURE.COMPLETED"
        ? "charge.success"
        : type === "PAYMENT.CAPTURE.DENIED" || type === "PAYMENT.CAPTURE.REFUNDED"
          ? "charge.failed"
          : "ignored";

      return {
        valid: true,
        eventId: event.id ? `paypal:${event.id}` : undefined,
        eventType,
        reference: event.resource?.custom_id,
        amountMinor: parseDecimalToMinor(event.resource?.amount?.value) ?? undefined,
        currency: event.resource?.amount?.currency_code?.toUpperCase(),
      };
    } catch {
      return { valid: false };
    }
  }
}
