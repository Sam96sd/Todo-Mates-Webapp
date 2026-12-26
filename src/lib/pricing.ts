/** What every visitor receives: one ready-to-use rate in NEW Syrian pounds per US dollar. */
export interface PublicExchange {
  /** Final rate, margin already included. */
  rate: number;
  roundTo: number;
  /** Automatic sources behind the rate. SYPNow's licence requires a visible credit. */
  sources: string[];
}

/** Rounds to the nearest multiple of `step` (halves go up), and never down to a free product. */
export function roundToNearest(amount: number, step: number): number {
  if (amount <= 0) return 0;
  const safeStep = step > 0 ? step : 1;
  // Rounding to 6 decimals first keeps floating-point noise from flipping an exact half.
  return Math.max(1, Math.round(Number((amount / safeStep).toFixed(6)))) * safeStep;
}

export function usdToSyp(usd: number, exchange: Pick<PublicExchange, "rate" | "roundTo">): number {
  return roundToNearest(usd * exchange.rate, exchange.roundTo);
}

export function formatSyp(amount: number, language: "ar" | "en"): string {
  const digits = amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return language === "ar" ? `${digits} ل.س` : `${digits} SYP`;
}
