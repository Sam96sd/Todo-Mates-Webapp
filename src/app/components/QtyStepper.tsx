import { Minus, Plus } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { MAX_QTY } from "../../lib/cart";

interface QtyStepperProps {
  qty: number;
  onChange: (qty: number) => void;
}

/** Going below 1 removes the product from the cart. */
export function QtyStepper({ qty, onChange }: QtyStepperProps) {
  const { t } = useLanguage();
  const buttonClass =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2D5016] text-[#F4ECD8] disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={buttonClass} aria-label={t.products.decreaseQty} onClick={() => onChange(qty - 1)}>
        <Minus size={15} />
      </button>
      <span className="min-w-6 text-center font-bold text-[#2C1A0E]" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        className={buttonClass}
        aria-label={t.products.increaseQty}
        disabled={qty >= MAX_QTY}
        onClick={() => onChange(qty + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
