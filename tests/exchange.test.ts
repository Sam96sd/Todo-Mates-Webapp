import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { sql } from "../src/lib/db";
import {
  checkRate,
  DEFAULT_CONFIG,
  getExchange,
  pickRate,
  saveExchangeConfig,
  toNewPounds,
  toPublicExchange,
  validateConfig,
  type ExchangeState,
} from "../api/_lib/exchange";

const empty: ExchangeState = { rate: null, source: null, updatedAt: null, results: [] };
const good: ExchangeState = { rate: 142, source: "A", updatedAt: new Date().toISOString(), results: [] };
let calls = 0;

function mockFetch(respond: (url: string) => Response) {
  globalThis.fetch = (async (url: string) => {
    calls++;
    return respond(String(url));
  }) as typeof fetch;
}
const quote = (sell: number) =>
  Response.json({
    ok: true,
    data: { currency: { code: "USD", cities: { damascus: { buy: sell - 100, sell } }, updated_at: new Date().toISOString() } },
  });

beforeEach(() => {
  calls = 0;
});

test("the most expensive source wins and failed ones are ignored", () => {
  const next = pickRate(
    [
      { name: "A", rate: 141, error: null },
      { name: "B", rate: 144, error: null },
      { name: "C", rate: null, error: "down" },
    ],
    empty
  );
  assert.equal(next.rate, 144);
  assert.equal(next.source, "B");
});

test("when every source fails the last good rate stays", () => {
  assert.equal(pickRate([{ name: "A", rate: null, error: "down" }], good).rate, 142);
});

test("old-pound, broken and wildly different numbers are rejected", () => {
  assert.ok(checkRate(14200, empty));
  assert.ok(checkRate(NaN, empty));
  assert.ok(checkRate(0, empty));
  assert.ok(checkRate(250, good));
  assert.equal(checkRate(150, good), null);
});

test("sp-today numbers in old pounds become new pounds", () => {
  assert.equal(toNewPounds(14550), 145.5);
  assert.equal(toNewPounds(142), 142);
});

test("margin applies in auto mode only", () => {
  assert.equal(toPublicExchange(DEFAULT_CONFIG, good).rate, 143);
  assert.deepEqual(toPublicExchange({ ...DEFAULT_CONFIG, mode: "manual", manualRate: 145 }, good), {
    rate: 145,
    roundTo: 50,
    sources: [],
  });
  assert.equal(toPublicExchange(DEFAULT_CONFIG, empty).rate, 143);
});

test("bad admin input is refused", () => {
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, manualRate: 14200 }), null);
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, margin: -1 }), null);
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, roundTo: 7 }), null);
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, mode: "x" }), null);
  assert.deepEqual(validateConfig(DEFAULT_CONFIG), DEFAULT_CONFIG);
});

test("without keys nothing is called and the hourly slot stays free", async () => {
  mockFetch(() => quote(142));
  const { exchange, admin } = await getExchange();
  assert.equal(calls, 0);
  assert.equal(admin.attemptedAt, null);
  assert.equal(exchange.rate, 143);
});

test("full flow: new key, errors, small quota, manual mode", async () => {
  await getExchange({ force: true });
  assert.equal(calls, 0);

  // The key is added after a recent attempt: it is used at once.
  process.env.SPTODAY_API_KEY = "test";
  mockFetch(() => new Response("", { status: 429 }));
  const failed = await getExchange();
  assert.equal(calls, 1);
  assert.equal(failed.exchange.rate, 143);
  assert.equal(failed.admin.state.results[0].error, "HTTP 429");

  // "Check now" retries a failing source, but does not spend quota on a working one.
  mockFetch(() => quote(14600));
  const worked = await getExchange({ force: true });
  assert.equal(worked.exchange.rate, 147);
  assert.deepEqual(worked.exchange.sources, ["sp-today"]);
  assert.equal(calls, 2);
  mockFetch(() => quote(14100));
  assert.equal((await getExchange({ force: true })).exchange.rate, 147);
  assert.equal((await getExchange()).exchange.rate, 147);
  assert.equal(calls, 2);

  await saveExchangeConfig({ ...DEFAULT_CONFIG, mode: "manual", manualRate: 150 });
  assert.equal((await getExchange()).exchange.rate, 150);
  await saveExchangeConfig(DEFAULT_CONFIG);
});

test("a rate from a removed source is replaced at once, without a new call", async () => {
  const checkedAt = new Date().toISOString();
  const old: ExchangeState = {
    rate: 148,
    source: "SYPNow",
    updatedAt: checkedAt,
    results: [
      { name: "SYPNow", rate: 148, error: null, checkedAt },
      { name: "sp-today", rate: 144, error: null, checkedAt },
    ],
  };
  await sql`UPDATE exchange_settings SET state = ${JSON.stringify(old)}::jsonb WHERE id = 1`;
  mockFetch(() => quote(14400));
  const { exchange } = await getExchange();
  assert.equal(exchange.rate, 145);
  assert.deepEqual(exchange.sources, ["sp-today"]);
  assert.equal(calls, 0);
});
