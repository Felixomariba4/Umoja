import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaystackProvider } from "./paystackProvider.js";
import { processVerifiedWebhook } from "./webhookProcessor.js";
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
