import type { CartItem } from "./cart";
import { formatSyp, roundToNearest, usdToSyp, type PublicExchange } from "./pricing";

/** Delivery inside Deir Atiyeh, in new Syrian pounds. The FAQ and About texts mention it too. */
export const LOCAL_DELIVERY_FEE = 150;

export interface DiscountTier {
  minQty: number;
  discountPct: number;
}

export interface OrderLine<T> {
  product: T;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface OrderSummary<T> {
  lines: OrderLine<T>[];
  /** Saved in the cart earlier, but sold out since. Never counted. */
  soldOut: T[];
  totalQty: number;
  subtotal: number;
  discountPct: number;
  savings: number;
  total: number;
  nextTier: DiscountTier | null;
}

export function summarizeOrder<T extends { id: string; price: number; sold_out?: boolean }>(
  cart: CartItem[],
  products: T[],
  exchange: PublicExchange | null,
  tiers: DiscountTier[]
): OrderSummary<T> {
  const lines: OrderLine<T>[] = [];
  const soldOut: T[] = [];
  for (const { productId, qty } of cart) {
    const product = products.find((p) => p.id === productId);
    if (!product) continue;
    if (product.sold_out) {
      soldOut.push(product);
      continue;
    }
    const unitPrice = exchange ? usdToSyp(product.price, exchange) : 0;
    lines.push({ product, qty, unitPrice, total: unitPrice * qty });
  }
  const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  const discountPct = sorted.filter((tier) => totalQty >= tier.minQty).pop()?.discountPct ?? 0;
  const nextTier = sorted.find((tier) => tier.minQty > totalQty && tier.discountPct > discountPct) ?? null;
  const total = roundToNearest(subtotal * (1 - discountPct / 100), exchange?.roundTo ?? 1);
  return { lines, soldOut, totalQty, subtotal, discountPct, savings: subtotal - total, total, nextTier };
}

/** "Add ..." needs the object form of the Arabic dual: قطعتين. */
export function formatPieces(count: number, language: "ar" | "en"): string {
  if (language === "en") return count === 1 ? "1 more piece" : `${count} more pieces`;
  if (count === 1) return "قطعة واحدة";
  if (count === 2) return "قطعتين";
  return count % 100 >= 3 && count % 100 <= 10 ? `${count} قطع` : `${count} قطعة`;
}

export interface CustomerDetails {
  name: string;
  method: "local" | "shipping";
  /** Address in Deir Atiyeh, or the city for Al-Kodmous. */
  place: string;
}

export function deliveryFee(method: CustomerDetails["method"]): number {
  return method === "local" ? LOCAL_DELIVERY_FEE : 0;
}

export function buildOrderMessage<T>(
  order: OrderSummary<T>,
  customer: CustomerDetails,
  language: "ar" | "en",
  nameOf: (product: T) => string
): string {
  const money = (amount: number) => formatSyp(amount, language);
  const fee = deliveryFee(customer.method);
  const isLocal = customer.method === "local";
  const items = order.lines.map((line) => `• ${nameOf(line.product)} × ${line.qty} — ${money(line.total)}`);
  const name = customer.name.trim();
  const place = customer.place.trim();

  if (language === "ar") {
    return [
      "مرحباً! أود تقديم طلب من تودو متة:",
      "",
      ...items,
      "",
      `عدد القطع: ${order.totalQty}`,
      `المجموع: ${money(order.subtotal)}`,
      ...(order.discountPct > 0 ? [`خصم الجملة (${order.discountPct}%): − ${money(order.savings)}`] : []),
      ...(isLocal ? [`التوصيل: ${money(fee)}`] : []),
      `الإجمالي: ${money(order.total + fee)}`,
      isLocal ? "(بالليرة السورية الجديدة)" : "(بالليرة السورية الجديدة، دون أجرة الشحن)",
      "",
      `الاسم: ${name}`,
      isLocal ? `التوصيل داخل ديرعطية: ${place}` : `الشحن عبر القدموس إلى: ${place}`,
    ].join("\n");
  }
  return [
    "Hello! I would like to place an order from Todo Mates:",
    "",
    ...items,
    "",
    `Pieces: ${order.totalQty}`,
    `Subtotal: ${money(order.subtotal)}`,
    ...(order.discountPct > 0 ? [`Bulk discount (${order.discountPct}%): − ${money(order.savings)}`] : []),
    ...(isLocal ? [`Delivery: ${money(fee)}`] : []),
    `Total: ${money(order.total + fee)}`,
    isLocal ? "(In new Syrian pounds)" : "(In new Syrian pounds, shipping cost not included)",
    "",
    `Name: ${name}`,
    isLocal ? `Delivery in Deir Atiyeh: ${place}` : `Shipping via Al-Kodmous to: ${place}`,
  ].join("\n");
}
