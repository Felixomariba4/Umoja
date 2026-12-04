import { describe, expect, it } from "vitest";
import { canDiscoverCampaign, canManageCampaign, canViewCampaign, confirmedRaisedMinor } from "./campaignRules.js";
import { Campaign, Contribution } from "./types.js";

const campaign: Campaign = {
  id: "c1", organizerId: "owner", title: "Community celebration", description: "A community celebration for our family.",
  category: "Wedding", targetMinor: 100000, currency: "KES", startsOn: "2026-01-01", endsOn: "2026-12-31",
  recipientType: "beneficiary", recipientName: "Amina", access: "public", status: "published",
  updates: [], photos: [], comments: [], createdAt: "2026-01-01T00:00:00Z",
};
const contribution = (id: string, status: Contribution["status"], amountMinor: number): Contribution => ({
  id, campaignId: "c1", userId: null, displayName: "Guest", amountMinor, currency: "KES",
  tribute: "", status, createdAt: "2026-01-01T00:00:00Z", reference: id, anonymous: false,
});

describe("campaign access and totals", () => {
  it("allows published unlisted campaigns by link but excludes them from discovery", () => {
    const unlisted = { ...campaign, access: "unlisted" as const };
    expect(canViewCampaign(unlisted)).toBe(true);
    expect(canDiscoverCampaign(unlisted)).toBe(false);
  });
  it("hides moderation states from non-owners while retaining manager access", () => {
    const hidden = { ...campaign, status: "hidden" as const };
    expect(canViewCampaign(hidden, "stranger")).toBe(false);
    expect(canViewCampaign(hidden, "owner")).toBe(true);
    expect(canManageCampaign(hidden, "stranger", true)).toBe(true);
  });
  it("counts only verified paid contributions, never pledges or pending/failed attempts", () => {
    const contributions = [
      contribution("paid", "paid", 1500),
      contribution("pending", "pending", 8000),
      contribution("failed", "failed", 4500),
      { ...contribution("other", "paid", 999), campaignId: "another" },
    ];
    expect(confirmedRaisedMinor("c1", contributions)).toBe(1500);
  });
});
