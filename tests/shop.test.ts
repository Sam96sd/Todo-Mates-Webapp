import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { injectMeta, shareImage } from "../api/_lib/page";
import { parseCart } from "../src/lib/cart";
import { viewCatalog } from "../src/lib/catalog";
import { buildOrderMessage, formatPieces, summarizeOrder } from "../src/lib/order";
import { findByKey, keyFromPath, productPath } from "../src/lib/productLink";

const products = [
  { id: "aaaa1111-1", name: "Romanisi Bombilla", nameAr: "مصاصة رومانيسي", description: "", price: 15, category: "bombilla", sold_out: true },
  { id: "bbbb2222-2", name: "Lourdes Bombilla", nameAr: "مصاصة لورديس", description: "", price: 13, category: "bombilla" },
  { id: "cccc3333-3", name: "Mini Matteo", nameAr: "جوزة ماتيو", description: "", price: 4, category: "gourd" },
];
const exchange = { rate: 145, roundTo: 50, sources: [] };
const tiers = [{ minQty: 6, discountPct: 5 }, { minQty: 3, discountPct: 3 }];
const all = { category: "all", query: "", sort: "default" as const, inStockOnly: false };
const ids = (list: { id: string }[]) => list.map((p) => p.id[0]).join("");

test("in-stock products come first in every order", () => {
  assert.equal(ids(viewCatalog(products, all)), "bca");
  assert.equal(ids(viewCatalog(products, { ...all, sort: "price-asc" })), "cba");
  assert.equal(ids(viewCatalog(products, { ...all, sort: "price-desc" })), "bca");
  assert.equal(ids(viewCatalog(products, { ...all, inStockOnly: true })), "bc");
  assert.equal(ids(products), "abc");
});

test("search ignores Arabic spelling variants and works in English", () => {
  assert.equal(ids(viewCatalog(products, { ...all, query: "مصاصه لورديس" })), "b");
  assert.equal(ids(viewCatalog(products, { ...all, query: " جُوزة " })), "c");
  assert.equal(ids(viewCatalog(products, { ...all, query: "ROMANISI" })), "a");
  assert.equal(ids(viewCatalog(products, { ...all, query: "zzz" })), "");
});

test("sold-out and deleted products never enter the total", () => {
  const order = summarizeOrder(
    [{ productId: "aaaa1111-1", qty: 5 }, { productId: "bbbb2222-2", qty: 2 }, { productId: "gone", qty: 1 }],
    products, exchange, tiers
  );
  assert.equal(order.totalQty, 2);
  assert.equal(order.total, 3800);
  assert.equal(order.soldOut.length, 1);
  assert.deepEqual(order.nextTier, { minQty: 3, discountPct: 3 });
});

test("the discount and the next step follow the tiers", () => {
  const order = (qty: number) => summarizeOrder([{ productId: "bbbb2222-2", qty }], products, exchange, tiers);
  assert.equal(order(3).discountPct, 3);
  assert.equal(order(3).total, 5550); // 5,700 - 3% = 5,529
  assert.equal(order(3).nextTier?.minQty, 6);
  assert.equal(order(6).nextTier, null);
});

test("Arabic piece counts", () => {
  assert.deepEqual([1, 2, 4, 11].map((n) => formatPieces(n, "ar")), ["قطعة واحدة", "قطعتين", "4 قطع", "11 قطعة"]);
});

test("the WhatsApp message carries the buyer, delivery and final total", () => {
  const order = summarizeOrder([{ productId: "bbbb2222-2", qty: 3 }], products, exchange, tiers);
  const local = buildOrderMessage(order, { name: " سامر ", method: "local", place: "الحي الغربي" }, "ar", (p) => p.nameAr);
  assert.match(local, /التوصيل: 150 ل\.س\nالإجمالي: 5,700 ل\.س/);
  assert.match(local, /الاسم: سامر\nالتوصيل داخل ديرعطية: الحي الغربي$/);
  const shipped = buildOrderMessage(order, { name: "S", method: "shipping", place: "حمص" }, "ar", (p) => p.nameAr);
  assert.match(shipped, /الإجمالي: 5,550 ل\.س\n.*دون أجرة الشحن/);
  assert.match(shipped, /القدموس إلى: حمص$/);
});

test("a damaged saved cart is ignored", () => {
  assert.deepEqual(parseCart("{bad"), []);
  assert.deepEqual(parseCart('{"a":1}'), []);
  assert.deepEqual(parseCart('[{"productId":"a","qty":2},{"productId":"b","qty":-1},null]'), [{ productId: "a", qty: 2 }]);
});

test("product links survive a rename", () => {
  const link = productPath(products[1]);
  assert.equal(link, "/p/lourdes-bombilla-bbbb2222");
  assert.equal(findByKey(products, keyFromPath("/p/old-name-bbbb2222"))?.name, "Lourdes Bombilla");
  assert.equal(keyFromPath("/"), null);
  assert.equal(productPath({ id: "dddd4444-9", name: "متة" }), "/p/dddd4444");
});

test("link previews get the product's tags, safely escaped", () => {
  const html = injectMeta(readFileSync("index.html", "utf8"), {
    title: 'جوزة "سورية" $& <b>', description: "وصف", url: "https://x/p/a", image: "https://x/i.jpg",
  });
  assert.ok(html.includes("<title>جوزة &quot;سورية&quot; $&amp; &lt;b&gt;</title>"));
  assert.ok(html.includes('property="og:title" content="جوزة &quot;سورية&quot; $&amp; &lt;b&gt;"'));
  assert.ok(html.includes('property="og:image" content="https://x/i.jpg"'));
  assert.ok(html.includes('rel="canonical" href="https://x/p/a"'));
  assert.equal(
    shareImage("https://res.cloudinary.com/x/image/upload/v1/a.png"),
    "https://res.cloudinary.com/x/image/upload/w_1200,h_630,c_pad,b_white,q_auto,f_jpg/v1/a.png"
  );
});
