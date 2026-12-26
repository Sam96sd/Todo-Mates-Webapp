import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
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
const quote = (sell: number, unit = "SYP_NEW") =>
  Response.json({ success: true, data: [{ pair: "USD_SYP", sourceType: "market", buy: sell - 1, sell }], meta: { unit } });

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
    roundStep: 10,
    sources: [],
  });
  assert.equal(toPublicExchange(DEFAULT_CONFIG, empty).rate, 143);
});

test("bad admin input is refused", () => {
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, manualRate: 14200 }), null);
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, margin: -1 }), null);
  assert.equal(validateConfig({ ...DEFAULT_CONFIG, roundStep: 7 }), null);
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

test("full flow: one call an hour, forced refresh, errors, manual mode", async () => {
  process.env.SYPNOW_API_KEY = "test";
  mockFetch(() => quote(142));
  assert.equal((await getExchange()).exchange.rate, 143);
  assert.equal(calls, 1);
  assert.equal((await getExchange()).exchange.rate, 143);
  assert.equal(calls, 1);

  mockFetch(() => quote(15000, "SYP_OLD"));
  const wrongUnit = await getExchange({ force: true });
  assert.equal(wrongUnit.exchange.rate, 143);
  assert.match(wrongUnit.admin.state.results[0].error ?? "", /unit/);

  mockFetch(() => new Response("", { status: 429 }));
  assert.equal((await getExchange({ force: true })).admin.state.results[0].error, "HTTP 429");

  await saveExchangeConfig({ ...DEFAULT_CONFIG, mode: "manual", manualRate: 150 });
  assert.equal((await getExchange()).exchange.rate, 150);
});

test("two sources: highest wins, and sp-today keeps its small quota", async () => {
  process.env.SPTODAY_API_KEY = "test";
  await saveExchangeConfig(DEFAULT_CONFIG);
  let spCalls = 0;
  let spSell = 14600;
  mockFetch((url) => {
    if (url.includes("sypnow.com")) return quote(142);
    spCalls++;
    return Response.json({
      ok: true,
      data: { currency: { code: "USD", cities: { damascus: { buy: 14500, sell: spSell } }, updated_at: new Date().toISOString() } },
    });
  });
  const first = await getExchange({ force: true });
  assert.equal(first.exchange.rate, 147);
  assert.deepEqual(first.exchange.sources, ["sp-today", "SYPNow"]);

  spSell = 14100;
  assert.equal((await getExchange({ force: true })).exchange.rate, 147);
  assert.equal(spCalls, 1);

  mockFetch((url) => (url.includes("sypnow.com") ? quote(148) : new Response("", { status: 500 })));
  const second = await getExchange({ force: true });
  assert.equal(second.exchange.rate, 149);
  assert.equal(second.admin.state.source, "SYPNow");
});

test("a key added later is used right away, without repeating the call", async () => {
  delete process.env.SPTODAY_API_KEY;
  mockFetch((url) => (url.includes("sypnow.com") ? quote(148) : new Response("", { status: 500 })));
  await getExchange({ force: true });
  process.env.SPTODAY_API_KEY = "test";
  calls = 0;
  mockFetch((url) =>
    url.includes("sypnow.com")
      ? quote(148)
      : Response.json({ ok: true, data: { currency: { cities: { damascus: { sell: 150 } } } } })
  );
  assert.equal((await getExchange()).exchange.rate, 151);
  assert.equal(calls, 1);
  await getExchange();
  assert.equal(calls, 1);
});
