import type { OrderSummary } from "../../lib/order";
import { formatSyp, type PublicExchange } from "../../lib/pricing";
import { interpolate, useLanguage } from "../i18n/LanguageContext";

interface OrderTotalProps {
  order: OrderSummary<unknown>;
  exchange: PublicExchange | null;
}

/** The amount to pay, with the price before the bulk discount crossed out and the amount saved. */
export function OrderTotal({ order, exchange }: OrderTotalProps) {
  const { t, language } = useLanguage();
  if (!exchange) return <strong>—</strong>;
  return (
    <span className="flex flex-col leading-tight whitespace-nowrap">
      {order.savings > 0 && (
        <del className="text-[0.8rem] text-[#F4ECD8]/70">{formatSyp(order.subtotal, language)}</del>
      )}
      <strong className={`text-lg ${order.savings > 0 ? "text-[#c5e87a]" : ""}`}>{formatSyp(order.total, language)}</strong>
      {order.savings > 0 && (
        <span className="mt-0.5 text-[0.78rem] font-semibold">
          {interpolate(t.cart.saved, { amount: formatSyp(order.savings, language) })}
        </span>
      )}
    </span>
  );
}
