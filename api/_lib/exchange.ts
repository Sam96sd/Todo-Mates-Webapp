import { sql } from "../../src/lib/db.js";
import type { PublicExchange } from "../../src/lib/pricing.js";

/** All rates are NEW Syrian pounds per US dollar (1 new pound = 100 old pounds). */
export interface ExchangeConfig {
  mode: "auto" | "manual";
  manualRate: number;
  /** Added to the market rate in auto mode. 1 new pound = 100 old pounds. */
  margin: number;
  roundStep: number;
}

export interface SourceResult {
  name: string;
  rate: number | null;
  error: string | null;
  /** When the source was last called. Missing if it has never been called. */
  checkedAt?: string;
}

export interface ExchangeState {
  rate: number | null;
  source: string | null;
  updatedAt: string | null;
  results: SourceResult[];
}

export interface AdminExchange extends ExchangeConfig {
  state: ExchangeState;
  attemptedAt: string | null;
}

export const DEFAULT_CONFIG: ExchangeConfig = { mode: "auto", manualRate: 143, margin: 1, roundStep: 10 };
const EMPTY_STATE: ExchangeState = { rate: null, source: null, updatedAt: null, results: [] };

/** Outside this range the number is almost certainly in old pounds or broken. */
const MIN_RATE = 20;
const MAX_RATE = 2000;
/** A bigger jump than this from a recent rate is treated as a source error, not a market move. */
const MAX_JUMP = 0.3;
const RECENT_MS = 3 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4000;
const HOUR_MS = 60 * 60 * 1000;
/** A quote older than this is not today's market. */
const MAX_QUOTE_AGE_MS = 3 * 24 * HOUR_MS;

interface RateSource {
  name: string;
  envKey: string;
  /** Hours between calls, chosen to stay inside the free monthly quota. */
  intervalHours: number;
  fetchSellRate: (apiKey: string) => Promise<number>;
}

function assertFresh(quotedAt: unknown) {
  const time = Date.parse(String(quotedAt));
  if (Number.isFinite(time) && Date.now() - time > MAX_QUOTE_AGE_MS) throw new Error("Quote is out of date");
}

const SOURCES: RateSource[] = [
  {
    name: "SYPNow",
    envKey: "SYPNOW_API_KEY",
    intervalHours: 1,
    // Docs: https://sypnow.com/en/api. Free plan: 1,000 requests a month, so one call an hour fits.
    async fetchSellRate(apiKey) {
      const res = await fetch("https://sypnow.com/api/v1/rates/latest?type=market&pair=USD_SYP", {
        headers: { "X-API-Key": apiKey },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body: any = await res.json();
      if (body?.meta?.unit && body.meta.unit !== "SYP_NEW") throw new Error(`Unexpected unit ${body.meta.unit}`);
      const quote = body?.data?.find?.((q: any) => q.pair === "USD_SYP" && q.sourceType === "market");
      assertFresh(quote?.timestamp);
      return Number(quote?.sell);
    },
  },
  {
    name: "sp-today",
    envKey: "SPTODAY_API_KEY",
    // Docs: https://api-v2.sp-today.com/api-dashboard/docs. Free plan: 100 requests a month.
    intervalHours: 8,
    async fetchSellRate(apiKey) {
      const res = await fetch("https://api-v2.sp-today.com/api/v1/currency/usd?lang=en", {
        headers: { "X-API-Key": apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body: any = await res.json();
      const currency = body?.data?.currency;
      assertFresh(currency?.updated_at);
      return toNewPounds(Number(currency?.cities?.damascus?.sell));
    },
  },
];

/** sp-today does not state its unit and its docs show old pounds. The two scales cannot overlap. */
export function toNewPounds(rate: number): number {
  return rate > MAX_RATE ? rate / 100 : rate;
}

export function checkRate(rate: number, previous: ExchangeState, now = Date.now()): string | null {
  if (!Number.isFinite(rate) || rate < MIN_RATE || rate > MAX_RATE) return "Rate out of range";
  const isRecent = previous.updatedAt && now - Date.parse(previous.updatedAt) < RECENT_MS;
  if (previous.rate && isRecent && Math.abs(rate - previous.rate) / previous.rate > MAX_JUMP) {
    return `Sudden jump from ${previous.rate} to ${rate}`;
  }
  return null;
}

/** The most expensive valid source wins. If none is valid, the last good rate stays. */
export function pickRate(results: SourceResult[], previous: ExchangeState, now = new Date()): ExchangeState {
  const best = results
    .filter((r) => r.rate !== null)
    .sort((a, b) => (b.rate as number) - (a.rate as number))[0];
  if (!best) return { ...previous, results };
  return { rate: best.rate, source: best.name, updatedAt: now.toISOString(), results };
}

export function toPublicExchange(config: ExchangeConfig, state: ExchangeState): PublicExchange {
  if (config.mode === "auto" && state.rate) {
    const names = [state.source, ...state.results.filter((r) => r.rate !== null).map((r) => r.name)];
    const sources = [...new Set(names.filter((name): name is string => Boolean(name)))];
    return { rate: state.rate + config.margin, roundStep: config.roundStep, sources };
  }
  return { rate: config.manualRate, roundStep: config.roundStep, sources: [] };
}

export function validateConfig(input: any): ExchangeConfig | null {
  const mode = input?.mode;
  const manualRate = Number(input?.manualRate);
  const margin = Number(input?.margin);
  const roundStep = Number(input?.roundStep);
  if (mode !== "auto" && mode !== "manual") return null;
  if (!(manualRate >= MIN_RATE && manualRate <= MAX_RATE)) return null;
  if (!(margin >= 0 && margin <= 100)) return null;
  if (![1, 5, 10, 25, 50, 100].includes(roundStep)) return null;
  return { mode, manualRate, margin, roundStep };
}

let tableReady: Promise<unknown> | null = null;

function ensureTable() {
  tableReady ??= (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS exchange_settings (
        id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        config JSONB NOT NULL,
        state JSONB NOT NULL,
        attempted_at TIMESTAMPTZ
      )
    `;
    await sql`
      INSERT INTO exchange_settings (id, config, state)
      VALUES (1, ${JSON.stringify(DEFAULT_CONFIG)}::jsonb, ${JSON.stringify(EMPTY_STATE)}::jsonb)
      ON CONFLICT (id) DO NOTHING
    `;
  })().catch((error) => {
    tableReady = null;
    throw error;
  });
  return tableReady;
}

interface ExchangeRow {
  config: ExchangeConfig;
  state: ExchangeState;
  attempted_at: Date | string | null;
}

async function readRow(): Promise<ExchangeRow> {
  const { rows } = await sql<ExchangeRow>`SELECT config, state, attempted_at FROM exchange_settings WHERE id = 1`;
  return {
    config: { ...DEFAULT_CONFIG, ...rows[0]?.config },
    state: { ...EMPTY_STATE, ...rows[0]?.state },
    attempted_at: rows[0]?.attempted_at ?? null,
  };
}

/** Only one caller per hour gets the slot, so parallel visitors cannot burn the monthly quota. */
async function claimHourlySlot(): Promise<boolean> {
  const { rowCount } = await sql`
    UPDATE exchange_settings SET attempted_at = NOW()
    WHERE id = 1 AND (attempted_at IS NULL OR attempted_at < NOW() - INTERVAL '60 minutes')
  `;
  return rowCount > 0;
}

async function refreshRate(previous: ExchangeState, force: boolean) {
  const results = await Promise.all(
    SOURCES.map(async ({ name, envKey, intervalHours, fetchSellRate }): Promise<SourceResult> => {
      const apiKey = process.env[envKey];
      if (!apiKey) return { name, rate: null, error: `${envKey} is not set` };
      // "Check now" skips the wait, except for a slow-interval source that is already working:
      // that would burn its small quota.
      const last = previous.results.find((r) => r.name === name);
      const mustWait = !force || (intervalHours > 1 && last?.rate != null);
      const age = last?.checkedAt ? Date.now() - Date.parse(last.checkedAt) : Infinity;
      // One minute of slack keeps hourly runs from drifting to every second hour.
      if (last && mustWait && age < intervalHours * HOUR_MS - 60_000) return last;
      const checkedAt = new Date().toISOString();
      try {
        const rate = await fetchSellRate(apiKey);
        const problem = checkRate(rate, previous);
        return problem ? { name, rate: null, error: problem, checkedAt } : { name, rate, error: null, checkedAt };
      } catch (error) {
        return { name, rate: null, error: error instanceof Error ? error.message : "Request failed", checkedAt };
      }
    })
  );
  const next = pickRate(results, previous);
  await sql`UPDATE exchange_settings SET state = ${JSON.stringify(next)}::jsonb WHERE id = 1`;
}

export async function getExchange(options: { force?: boolean } = {}) {
  await ensureTable();
  let row = await readRow();
  const lastAttempt = row.attempted_at ? new Date(row.attempted_at).getTime() : 0;
  // Previews share this database but may have no keys. They must not take the hourly slot from the live site.
  const ready = SOURCES.filter((s) => process.env[s.envKey]);
  const isActive = row.config.mode === "auto" && ready.length > 0;
  const isDue = isActive && Date.now() - lastAttempt > HOUR_MS;
  // A newly added key is used at once instead of waiting for the next hour.
  const hasNewSource =
    isActive && ready.some((s) => !row.state.results.find((r) => r.name === s.name)?.checkedAt);

  if (options.force) {
    await sql`UPDATE exchange_settings SET attempted_at = NOW() WHERE id = 1`;
    await refreshRate(row.state, true);
    row = await readRow();
  } else if (hasNewSource || (isDue && (await claimHourlySlot()))) {
    await refreshRate(row.state, false);
    row = await readRow();
  }

  const admin: AdminExchange = {
    ...row.config,
    state: row.state,
    attemptedAt: row.attempted_at ? new Date(row.attempted_at).toISOString() : null,
  };
  return { exchange: toPublicExchange(row.config, row.state), admin };
}

export async function saveExchangeConfig(config: ExchangeConfig) {
  await ensureTable();
  await sql`UPDATE exchange_settings SET config = ${JSON.stringify(config)}::jsonb WHERE id = 1`;
}
