import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaystackProvider } from "./paystackProvider.js";
import { IntaSendProvider } from "./intasendProvider.js";
import { PayPalProvider } from "./paypalProvider.js";
import { processVerifiedWebhook } from "./webhookProcessor.js";
import { confirmedRaisedMinor } from "../domain/campaignRules.js";
import { Contribution } from "../domain/types.js";

const secret = "local-test-webhook-secret";
const body = JSON.stringify({ event: "charge.success", data: { id: 742, reference: "ref_1", amount: 12500, currency: "KES" } });
const signature = createHmac("sha512", secret).update(body).digest("hex");
const contribution: Contribution = {
  id: "contrib_1", campaignId: "campaign_1", userId: null, displayName: null, amountMinor: 12500,
  currency: "KES", tribute: "", status: "pending", createdAt: "2026-01-01T00:00:00Z", reference: "ref_1", anonymous: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("payment safety and paystack subaccount onboarding", () => {
  it("blocks hosted checkout until an organizer has a linked Paystack subaccount and Kenya verification", async () => {
    const provider = new PaystackProvider(true, "test-secret", secret);
    const result = await provider.initializeCheckout({
      reference: "ref_1", amountMinor: 12500, currency: "KES", email: "donor@example.test", campaignId: "campaign_1",
    });
    expect(result.status).toBe("blocked");
    expect(result.authorizationUrl).toBeUndefined();
  });

  it("validates ACCT_ format and supports dual-mode subaccount verification", async () => {
    const previewProvider = new PaystackProvider(false, "", secret);
    const invalid = await previewProvider.verifySubaccount("bad_code");
    expect(invalid.ok).toBe(false);
    expect(invalid.status).toBe("failed");

    const pending = await previewProvider.verifySubaccount("ACCT_kenya123");
    expect(pending.ok).toBe(true);
    expect(pending.status).toBe("pending_api_check");

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      status: true,
      data: { active: true, business_name: "Umoja Test Harambee", settlement_bank: "M-Pesa" },
    }), { status: 200 })));
    const liveProvider = new PaystackProvider(true, "sk_test_123", secret);
    const verified = await liveProvider.verifySubaccount("ACCT_kenya123");
    expect(verified).toMatchObject({
      ok: true,
      status: "verified",
      businessName: "Umoja Test Harambee",
      settlementBank: "M-Pesa",
    });
  });

  it("initializes Paystack checkout with KES and organizer subaccount when verified", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? "{}"));
      expect(parsed).toMatchObject({
        email: "donor@example.test",
        amount: 12500,
        currency: "KES",
        reference: "ref_1",
        subaccount: "ACCT_kenya123",
        bearer: "subaccount",
      });
      return new Response(JSON.stringify({
        status: true,
        data: { authorization_url: "https://checkout.paystack.com/test123" },
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new PaystackProvider(true, "sk_test_123", secret);
    const result = await provider.initializeCheckout({
      reference: "ref_1",
      amountMinor: 12500,
      currency: "KES",
      email: "donor@example.test",
      campaignId: "campaign_1",
      subaccountCode: "ACCT_kenya123",
    });
    expect(result).toMatchObject({
      status: "ready",
      reference: "ref_1",
      authorizationUrl: "https://checkout.paystack.com/test123",
    });
  });

  it("verifies webhook HMAC against exact body bytes and rejects tampering", () => {
    const provider = new PaystackProvider(false, "", secret);
    expect(provider.verifyWebhook(body, signature)).toMatchObject({ valid: true, eventId: "742", paidReference: "ref_1" });
    expect(provider.verifyWebhook(body, "bad-signature").valid).toBe(false);
    expect(provider.verifyWebhook(`${body} `, signature).valid).toBe(false);
  });

  it("reconciles currency and amount then processes repeated success events idempotently", () => {
    const attempts = new Map([["ref_1", { reference: "ref_1", contributionId: "contrib_1", amountMinor: 12500, currency: "KES" as const }]]);
    const contributions = new Map([[contribution.id, { ...contribution }]]);
    const processed = new Set<string>();
    const event = { eventId: "742", eventType: "charge.success", reference: "ref_1", amount: 12500, currency: "KES" };
    expect(processVerifiedWebhook(event, attempts, contributions, processed)).toBe("processed");
    expect(contributions.get(contribution.id)?.status).toBe("paid");
    expect(processVerifiedWebhook(event, attempts, contributions, processed)).toBe("duplicate");
    expect(processed.size).toBe(1);
  });

  it("does not mutate or mark an unreconciled webhook as processed", () => {
    const attempts = new Map([["ref_1", { reference: "ref_1", contributionId: "contrib_1", amountMinor: 12500, currency: "KES" as const }]]);
    const contributions = new Map([[contribution.id, { ...contribution }]]);
    const processed = new Set<string>();
    expect(processVerifiedWebhook({ eventId: "wrong", eventType: "charge.success", reference: "ref_1", amount: 1, currency: "KES" }, attempts, contributions, processed)).toBe("mismatch");
    expect(contributions.get(contribution.id)?.status).toBe("pending");
    expect(processed.size).toBe(0);
  });
});

describe("IntaSend KES checkout and webhooks", () => {
  it("blocks checkout cleanly when keys are absent and initializes hosted checkout when configured", async () => {
    const unconfigured = new IntaSendProvider("", "", "");
    const blocked = await unconfigured.initializeCheckout({
      reference: "ref_is_1", amountMinor: 150000, currency: "KES", email: "donor@example.test", campaignId: "c1",
    });
    expect(blocked.status).toBe("blocked");

    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers["X-IntaSend-Public-API-Key"]).toBe("ISPubKey_test_123");
      const parsed = JSON.parse(String(init?.body ?? "{}"));
      expect(parsed).toMatchObject({ amount: 1500, currency: "KES", api_ref: "ref_is_1", wallet_id: "WALLET_7" });
      return new Response(JSON.stringify({ id: "chk_1", url: "https://sandbox.intasend.com/checkout/chk_1/express/" }), { status: 200 });
    }));

    const configured = new IntaSendProvider("ISPubKey_test_123", "ISSecretKey_test_123", "chal-1");
    const ready = await configured.initializeCheckout({
      reference: "ref_is_1", amountMinor: 150000, currency: "KES", email: "donor@example.test", campaignId: "c1", walletId: "WALLET_7",
    });
    expect(ready).toMatchObject({
      status: "ready",
      providerOrderId: "chk_1",
      authorizationUrl: "https://sandbox.intasend.com/checkout/chk_1/express/",
    });
  });

  it("verifies IntaSend webhook challenge and converts decimal amounts safely into minor units", () => {
    const provider = new IntaSendProvider("ISPubKey_test_123", "ISSecretKey_test_123", "my-secret-challenge");
    const validRaw = JSON.stringify({
      invoice_id: "INV99", state: "COMPLETE", value: "1500.00", currency: "KES", api_ref: "ref_is_1", challenge: "my-secret-challenge",
    });
    expect(provider.verifyWebhook(validRaw)).toMatchObject({
      valid: true, eventId: "intasend:INV99:COMPLETE", eventType: "charge.success", reference: "ref_is_1", amountMinor: 150000, currency: "KES",
    });
    const wrongRaw = JSON.stringify({ invoice_id: "INV99", state: "COMPLETE", challenge: "wrong" });
    expect(provider.verifyWebhook(wrongRaw).valid).toBe(false);
  });
});

describe("PayPal USD checkout, capture, webhook verification, and currency separation", () => {
  it("blocks when unconfigured or non-USD, and initializes + captures USD orders cleanly", async () => {
    const unconfigured = new PayPalProvider("", "", "", "sandbox");
    expect((await unconfigured.initializeCheckout({
      reference: "ref_pp_1", amountMinor: 2500, currency: "USD", email: "donor@example.test", campaignId: "c1",
    })).status).toBe("blocked");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/v1/oauth2/token")) {
        return new Response(JSON.stringify({ access_token: "pp-token-1" }), { status: 200 });
      }
      if (url.endsWith("/v2/checkout/orders")) {
        return new Response(JSON.stringify({
          id: "ORDER_123",
          links: [{ rel: "approve", href: "https://www.sandbox.paypal.com/checkoutnow?token=ORDER_123" }],
        }), { status: 201 });
      }
      if (url.endsWith("/v2/checkout/orders/ORDER_123/capture")) {
        return new Response(JSON.stringify({
          status: "COMPLETED",
          purchase_units: [{
            custom_id: "ref_pp_1",
            payments: { captures: [{ id: "CAP_1", status: "COMPLETED", custom_id: "ref_pp_1", amount: { currency_code: "USD", value: "25.00" } }] },
          }],
        }), { status: 201 });
      }
      if (url.endsWith("/v1/notifications/verify-webhook-signature")) {
        return new Response(JSON.stringify({ verification_status: "SUCCESS" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new PayPalProvider("client-id", "client-secret", "wh-id-1", "sandbox");
    expect((await provider.initializeCheckout({
      reference: "ref_pp_bad", amountMinor: 2500, currency: "KES", email: "donor@example.test", campaignId: "c1",
    })).status).toBe("blocked");

    const ready = await provider.initializeCheckout({
      reference: "ref_pp_1", amountMinor: 2500, currency: "USD", email: "donor@example.test", campaignId: "c1", paypalEmail: "org@example.test",
    });
    expect(ready).toMatchObject({
      status: "ready",
      providerOrderId: "ORDER_123",
      authorizationUrl: "https://www.sandbox.paypal.com/checkoutnow?token=ORDER_123",
    });

    const capture = await provider.captureOrder("ORDER_123");
    expect(capture).toMatchObject({
      ok: true, status: "completed", reference: "ref_pp_1", amountMinor: 2500, currency: "USD", captureId: "CAP_1",
    });

    const webhookResult = await provider.verifyWebhook({
      "paypal-auth-algo": "SHA256withRSA",
      "paypal-cert-url": "https://api.sandbox.paypal.com/cert",
      "paypal-transmission-id": "tx-1",
      "paypal-transmission-sig": "sig-1",
      "paypal-transmission-time": "2026-12-05T12:00:00Z",
    }, JSON.stringify({
      id: "WH_EVT_1",
      event_type: "PAYMENT.CAPTURE.COMPLETED",
      resource: { id: "CAP_1", custom_id: "ref_pp_1", amount: { currency_code: "USD", value: "25.00" } },
    }));
    expect(webhookResult).toMatchObject({
      valid: true, eventId: "paypal:WH_EVT_1", eventType: "charge.success", reference: "ref_pp_1", amountMinor: 2500, currency: "USD",
    });

    const contributions: Contribution[] = [
      { ...contribution, id: "k1", campaignId: "c1", currency: "KES", amountMinor: 50000, status: "paid" },
      { ...contribution, id: "u1", campaignId: "c1", currency: "USD", amountMinor: 2500, status: "paid", reference: "ref_pp_1" },
    ];
    expect(confirmedRaisedMinor("c1", contributions, "KES")).toBe(50000);
    expect(confirmedRaisedMinor("c1", contributions, "USD")).toBe(2500);
  });
});
