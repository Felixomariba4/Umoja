export interface CheckoutRequest {
  reference: string;
  amountMinor: number;
  currency: "KES";
  email: string;
  campaignId: string;
  subaccountCode?: string;
}
export interface CheckoutResult {
  status: "blocked" | "ready";
  message: string;
  authorizationUrl?: string;
  reference: string;
}
export interface SubaccountVerificationResult {
  ok: boolean;
  status: "pending_api_check" | "verified" | "failed";
  businessName?: string;
  settlementBank?: string;
  message: string;
}
export interface PaymentProvider {
  initializeCheckout(request: CheckoutRequest): Promise<CheckoutResult>;
  verifySubaccount(subaccountCode: string): Promise<SubaccountVerificationResult>;
  verifyWebhook(rawBody: string, signature: string | undefined): { valid: boolean; eventId?: string; paidReference?: string };
}
