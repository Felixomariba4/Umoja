export interface CheckoutRequest {
  reference: string;
  amountMinor: number;
  currency: "KES";
  email: string;
  campaignId: string;
}
export interface CheckoutResult {
  status: "blocked" | "ready";
  message: string;
  authorizationUrl?: string;
  reference: string;
}
export interface PaymentProvider {
  initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult>;
  verifyWebhook(rawBody: string, signature: string | undefined): { valid: boolean; eventId?: string; paidReference?: string };
}
