/** What every visitor receives: one ready-to-use rate in NEW Syrian pounds per US dollar. */
export interface PublicExchange {
  /** Final rate, margin already included. */
  rate: number;
  roundStep: number;
  /** Set only when an automatic source supplied the rate (its licence requires a visible credit). */
  source: string | null;
}

/** Prices always round UP to the next multiple of `step`, so rounding never sells below the rate. */
export function roundUpTo(amount: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  // Rounding to 6 decimals first stops 2150.0000000001 from jumping a whole step.
  return Math.ceil(Number((amount / safeStep).toFixed(6))) * safeStep;
}

export function usdToSyp(usd: number, exchange: Pick<PublicExchange, "rate" | "roundStep">): number {
  return roundUpTo(usd * exchange.rate, exchange.roundStep);
}

export function formatSyp(amount: number, language: "ar" | "en"): string {
  const digits = amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return language === "ar" ? `${digits} ل.س` : `${digits} SYP`;
}
