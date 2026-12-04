import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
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

describe("payment safety", () => {
  it("blocks hosted checkout until the unverified organizer payout path is approved", async () => {
    const provider = new PaystackProvider(true, "test-secret", secret);
    const result = await provider.initializeCheckout({
      reference: "ref_1", amountMinor: 12500, currency: "KES", email: "donor@example.test", campaignId: "campaign_1",
    });
    expect(result.status).toBe("blocked");
    expect(result.authorizationUrl).toBeUndefined();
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
