import { CurrencyCode, PaymentGateway } from "../domain/types.js";

export interface CheckoutRequest {
  reference: string;
  amountMinor: number;
  currency: CurrencyCode;
  email: string;
  campaignId: string;
  provider?: PaymentGateway;
  subaccountCode?: string;
  walletId?: string;
  paypalEmail?: string;
  phoneNumber?: string;
  returnUrl?: string;
  cancelUrl?: string;
}
export interface CheckoutResult {
  status: "blocked" | "ready";
  message: string;
  authorizationUrl?: string;
  providerOrderId?: string;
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
