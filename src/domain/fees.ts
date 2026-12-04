export interface FeeBreakdown {
  grossMinor: number;
  providerChargeMinor: number;
  platformFeeMinor: number;
  netMinor: number;
  currency: "KES";
}

// Integer-only MVP fee. Provider charges are unknown until Paystack Kenya is verified.
export function calculateFees(grossMinor: number, platformRateBasisPoints = 0): FeeBreakdown {
  if (!Number.isSafeInteger(grossMinor) || grossMinor <= 0) throw new Error("Invalid gross amount");
  if (!Number.isSafeInteger(platformRateBasisPoints) || platformRateBasisPoints < 0) throw new Error("Invalid fee rate");
  const platformFeeMinor = Math.floor((grossMinor * platformRateBasisPoints) / 10000);
  return {
    grossMinor,
    providerChargeMinor: 0,
    platformFeeMinor,
    netMinor: grossMinor - platformFeeMinor,
    currency: "KES",
  };
}
