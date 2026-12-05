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

export function confirmedRaisedMinor(
  campaignId: string,
  contributions: Iterable<Contribution>,
  currency: Contribution["currency"] = "KES",
): number {
  let total = 0;
  for (const contribution of contributions) {
    if (contribution.campaignId === campaignId && contribution.status === "paid" && contribution.currency === currency) {
      total += contribution.amountMinor;
    }
  }
  return total;
}

export function paymentAttemptMatches(attempt: { amountMinor: number; currency: string } | undefined, amount: unknown, currency: unknown): boolean {
  return !!attempt && Number.isSafeInteger(amount) && attempt.amountMinor === amount && attempt.currency === currency;
}

/** Masks an email address so full personal email strings are never exposed in moderation/admin lists. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "hidden";
  const prefix = local.slice(0, 1);
  return `${prefix}***@${domain}`;
}

/** Strips organizerId and masks recipientName for non-manager/public campaign payloads. */
export function sanitizeCampaignView<T extends Campaign>(
  campaign: T,
  includePrivate: boolean,
): Omit<T, "organizerId"> & { canManage: boolean } {
  const { organizerId: _omitted, ...rest } = campaign;
  return {
    ...rest,
    recipientName: includePrivate ? campaign.recipientName : "Private beneficiary",
    canManage: includePrivate,
  };
}
