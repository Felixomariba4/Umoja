export type Role = "organizer" | "contributor" | "admin";
export type CampaignStatus = "draft" | "published" | "hidden" | "suspended";
export type RecipientType = "organizer" | "beneficiary" | "organization";
export type Visibility = "public" | "unlisted";
export type PaymentGateway = "paystack" | "intasend" | "paypal";
export type CurrencyCode = "KES" | "USD";
export type PayoutChannel = "mpesa" | "bank" | "card_subaccount" | "intasend_wallet" | "paypal_email";
export type PaystackSubaccountStatus = "pending_api_check" | "verified" | "failed";

export interface PayoutMethodPreference {
  provider?: PaymentGateway;
  channel: PayoutChannel;
  accountLabel?: string;
  settlementCurrency: CurrencyCode;
  subaccountCode?: string;
  businessName?: string;
  settlementBank?: string;
  intasendWalletId?: string;
  paypalEmail?: string;
  verificationStatus?: PaystackSubaccountStatus;
  updatedAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  gender?: "woman" | "man" | "non_binary" | "self_described" | "prefer_not_to_say";
  passwordHash?: string;
  phone?: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  suspended?: boolean;
  acceptedRulesVersion?: string;
  acceptedRulesAt?: string;
  defaultAnonymous?: boolean;
  payoutMethod?: PayoutMethodPreference;
}
export interface Campaign {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  category: string;
  customCategory?: string;
  targetMinor: number;
  currency: "KES";
  startsOn: string;
  endsOn: string;
  coverImage?: string;
  recipientType: RecipientType;
  recipientName: string;
  access: Visibility;
  status: CampaignStatus;
  updates: CampaignUpdate[];
  photos: CampaignPhoto[];
  comments: CampaignComment[];
  createdAt: string;
}
export interface CampaignUpdate {
  id: string;
  message: string;
  createdAt: string;
}
export interface CampaignPhoto {
  id: string;
  url: string;
  caption: string;
  createdAt: string;
}
export interface CampaignComment {
  id: string;
  displayName: string;
  message: string;
  createdAt: string;
}
export interface Contribution {
  id: string;
  campaignId: string;
  userId: string | null;
  displayName: string | null;
  amountMinor: number;
  currency: CurrencyCode;
  provider?: PaymentGateway;
  providerOrderId?: string;
  tribute: string;
  status: "pending" | "paid" | "failed";
  createdAt: string;
  reference: string;
  anonymous: boolean;
}
export interface Pledge {
  id: string;
  campaignId: string;
  userId: string | null;
  displayName: string;
  amountMinor: number;
  note: string;
  createdAt: string;
}
export interface Report {
  id: string;
  campaignId: string;
  reporterId: string;
  reason: string;
  createdAt: string;
  status: "open" | "reviewed" | "dismissed";
}
