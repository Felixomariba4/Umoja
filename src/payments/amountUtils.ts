/** Converts a major-unit decimal string or finite number (up to 2 decimal places) into exact integer minor units. */
export function parseDecimalToMinor(value: unknown): number | null {
  const normalized = typeof value === "number"
    ? (Number.isFinite(value) ? value.toFixed(2) : "")
    : typeof value === "string"
      ? value.trim()
      : "";
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  const whole = Number(match[1]);
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  const minor = whole * 100 + cents;
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Formats integer minor units as a 2-decimal major-unit string. */
export function formatMinorToDecimal(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2);
}
