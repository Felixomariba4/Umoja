import { Contribution, CurrencyCode } from "../domain/types.js";
import { paymentAttemptMatches } from "../domain/campaignRules.js";

type Attempt = { reference: string; contributionId: string; amountMinor: number; currency: CurrencyCode };
type VerifiedEvent = { eventId: string; eventType: string; reference?: string; amount?: unknown; currency?: unknown };

export function processVerifiedWebhook(
  event: VerifiedEvent,
  attempts: Map<string, Attempt>,
  contributions: Map<string, Contribution>,
  processedEventIds: Set<string>,
): "processed" | "duplicate" | "ignored" | "mismatch" {
  if (processedEventIds.has(event.eventId)) return "duplicate";
  if (event.eventType === "charge.success" || event.eventType === "charge.failed") {
    const attempt = event.reference ? attempts.get(event.reference) : undefined;
    if (!paymentAttemptMatches(attempt, event.amount, event.currency)) return "mismatch";
    const contribution = contributions.get(attempt!.contributionId);
    if (!contribution || contribution.status === "failed" && event.eventType === "charge.success") return "mismatch";
    if (event.eventType === "charge.success") contribution.status = "paid";
    else if (contribution.status === "pending") contribution.status = "failed";
  } else {
    processedEventIds.add(event.eventId);
    return "ignored";
  }
  processedEventIds.add(event.eventId);
  return "processed";
}
