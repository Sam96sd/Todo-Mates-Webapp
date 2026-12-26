import { ShoppingCart } from "lucide-react";
import { formatSyp, type PublicExchange } from "../../lib/pricing";
import type { OrderSummary } from "../../lib/order";
import { interpolate, useLanguage } from "../i18n/LanguageContext";
import { DiscountNudge } from "./DiscountNudge";

interface CartBarProps {
  order: OrderSummary<unknown>;
  exchange: PublicExchange | null;
  onOpen: () => void;
}

/** Stays at the bottom of the screen while the cart has something in it. */
export function CartBar({ order, exchange, onOpen }: CartBarProps) {
  const { t, language } = useLanguage();
  if (order.totalQty === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center sm:px-4 sm:pb-4">
      <div
        className="pointer-events-auto w-full max-w-xl bg-[#234012] px-4 pt-3 shadow-[0_-4px_20px_rgba(44,26,14,0.3)] sm:rounded-xl"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <DiscountNudge order={order} onDark />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[#F4ECD8]" aria-live="polite">
            <ShoppingCart size={18} className="shrink-0" />
            <span className="text-sm">{interpolate(t.cart.count, { qty: order.totalQty })}</span>
            <strong className="whitespace-nowrap">{exchange ? formatSyp(order.total, language) : "—"}</strong>
          </p>
          <button
            type="button"
            onClick={onOpen}
            className="shrink-0 rounded-md bg-[#c5e87a] px-5 py-2.5 text-sm font-bold text-[#1e3a0f]"
          >
            {t.cart.checkout}
          </button>
        </div>
      </div>
    </div>
  );
}
