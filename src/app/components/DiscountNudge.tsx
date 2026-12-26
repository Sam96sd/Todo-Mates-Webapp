import { formatPieces, type OrderSummary } from "../../lib/order";
import { interpolate, useLanguage } from "../i18n/LanguageContext";

interface DiscountNudgeProps {
  order: OrderSummary<unknown>;
  /** Light text for green backgrounds. */
  onDark?: boolean;
}

/** Tells the buyer how many pieces are left until the next bulk discount. */
export function DiscountNudge({ order, onDark = false }: DiscountNudgeProps) {
  const { t, language } = useLanguage();
  const { totalQty, discountPct, nextTier } = order;
  if (!nextTier && discountPct === 0) return null;

  const text = nextTier
    ? interpolate(discountPct > 0 ? t.cart.nudgeMore : t.cart.nudgeFirst, {
        current: discountPct,
        pieces: formatPieces(nextTier.minQty - totalQty, language),
        pct: nextTier.discountPct,
      })
    : interpolate(t.cart.nudgeMax, { current: discountPct });
  const progress = nextTier ? (totalQty / nextTier.minQty) * 100 : 100;

  return (
    <div className={onDark ? "text-[#c5e87a]" : "text-[#2D5016]"}>
      <p className="text-[0.8rem] font-semibold">🎁 {text}</p>
      <div className={`mt-1.5 h-1.5 overflow-hidden rounded-full ${onDark ? "bg-white/20" : "bg-[#2D5016]/15"}`}>
        <div className="h-full rounded-full bg-current transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
