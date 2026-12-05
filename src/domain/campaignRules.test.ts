import { describe, expect, it } from "vitest";
import {
  canDiscoverCampaign,
  canManageCampaign,
  canViewCampaign,
  confirmedRaisedMinor,
  maskEmail,
  sanitizeCampaignView,
} from "./campaignRules.js";
import {
  CAMPAIGN_CATEGORIES,
  CATEGORY_DETAILS,
  CATEGORY_GROUPS,
  CATEGORY_LABELS,
  getCategoryInfo,
  getCategoryLabel,
  isValidCategorySelection,
  resolveCategoryFields,
} from "./categories.js";
import { UMOJA_RULES_VERSION, UMOJA_RULE_SECTIONS } from "./rules.js";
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

describe("campaign categories and labels", () => {
  it("defines all 13 curated categories with group coverage and bilingual labels", () => {
    expect(CAMPAIGN_CATEGORIES).toHaveLength(13);
    const grouped = CATEGORY_GROUPS.flatMap((group) => group.categories);
    expect([...grouped, "Other"]).toEqual([...CAMPAIGN_CATEGORIES]);
    for (const category of CAMPAIGN_CATEGORIES) {
      expect(CATEGORY_LABELS[category].en.length).toBeGreaterThan(0);
      expect(CATEGORY_LABELS[category].sw.length).toBeGreaterThan(0);
      expect(CATEGORY_DETAILS[category].image).toMatch(/^\/categories\/[a-z]+\.(svg|jpg)$/);
      expect(getCategoryInfo(category, "en").description.length).toBeGreaterThan(10);
      expect(getCategoryInfo(category, "sw").description.length).toBeGreaterThan(10);
    }
    expect(getCategoryInfo("All", "en").image).toBe("/categories/all.svg");
  });

  it("formats localized labels and prefers customCategory when category is Other", () => {
    expect(getCategoryLabel("Medical & health", "en")).toBe("Medical & health");
    expect(getCategoryLabel("Medical & health", "sw")).toBe("Matibabu na afya");
    expect(getCategoryLabel("Other", "sw")).toBe("Nyingine");
    expect(getCategoryLabel("Other", "en", "Borehole project")).toBe("Borehole project");
    expect(getCategoryLabel("Wedding", "en", "Ignored custom")).toBe("Wedding");
  });

  it("validates and normalizes customCategory only when Other is chosen", () => {
    expect(isValidCategorySelection("Education & school fees")).toBe(true);
    expect(isValidCategorySelection("Other")).toBe(false);
    expect(isValidCategorySelection("Other", "A")).toBe(false);
    expect(isValidCategorySelection("Other", "Community borehole")).toBe(true);
    expect(resolveCategoryFields("Wedding", "Custom")).toEqual({ category: "Wedding", customCategory: undefined });
    expect(resolveCategoryFields("Other", "  Borehole  ")).toEqual({ category: "Other", customCategory: "Borehole" });
  });
});

describe("umoja rules and strict personal privacy", () => {
  it("provides bilingual Kenyan celebration, Paystack compliance, and privacy rules", () => {
    expect(UMOJA_RULES_VERSION).toBe("2026-12-01");
    expect(UMOJA_RULE_SECTIONS.map((s) => s.id)).toEqual([
      "kenyan-celebrations",
      "paystack-compliance",
      "personal-privacy",
    ]);
    for (const section of UMOJA_RULE_SECTIONS) {
      expect(section.title.en.length).toBeGreaterThan(0);
      expect(section.title.sw.length).toBeGreaterThan(0);
      expect(section.items.length).toBeGreaterThan(0);
      for (const item of section.items) {
        expect(item.en.length).toBeGreaterThan(0);
        expect(item.sw.length).toBeGreaterThan(0);
      }
    }
    const paystackText = UMOJA_RULE_SECTIONS[1].items.map((i) => i.en).join(" ");
    expect(paystackText).toMatch(/political/i);
    expect(paystackText).toMatch(/gambling|betting|raffle/i);
  });

  it("strips organizerId and masks recipientName for public views while preserving manager access", () => {
    const publicView = sanitizeCampaignView(campaign, false);
    expect("organizerId" in publicView).toBe(false);
    expect(publicView.canManage).toBe(false);
    expect(publicView.recipientName).toBe("Private beneficiary");

    const ownerView = sanitizeCampaignView(campaign, true);
    expect("organizerId" in ownerView).toBe(false);
    expect(ownerView.canManage).toBe(true);
    expect(ownerView.recipientName).toBe("Amina");
  });

  it("masks personal email addresses", () => {
    expect(maskEmail("amina@example.com")).toBe("a***@example.com");
    expect(maskEmail("invalid")).toBe("hidden");
  });
});
