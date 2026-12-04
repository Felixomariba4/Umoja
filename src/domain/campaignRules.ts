import { Campaign, Contribution } from "./types.js";

export function canManageCampaign(campaign: Campaign, userId?: string, isAdmin = false): boolean {
  return Boolean(userId && (campaign.organizerId === userId || isAdmin));
}

export function canViewCampaign(campaign: Campaign, userId?: string, isAdmin = false): boolean {
  return campaign.status === "published" || canManageCampaign(campaign, userId, isAdmin);
}

export function canDiscoverCampaign(campaign: Campaign): boolean {
  return campaign.status === "published" && campaign.access === "public";
}

export function confirmedRaisedMinor(campaignId: string, contributions: Iterable<Contribution>): number {
  let total = 0;
  for (const contribution of contributions) {
    if (contribution.campaignId === campaignId && contribution.status === "paid") total += contribution.amountMinor;
  }
  return total;
}

export function paymentAttemptMatches(attempt: { amountMinor: number; currency: string } | undefined, amount: unknown, currency: unknown): boolean {
  return !!attempt && Number.isSafeInteger(amount) && attempt.amountMinor === amount && attempt.currency === currency;
}
