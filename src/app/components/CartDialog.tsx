import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { buildOrderMessage, deliveryFee, LOCAL_DELIVERY_FEE, type CustomerDetails, type OrderSummary } from "../../lib/order";
import { formatSyp } from "../../lib/pricing";
import { buildWhatsAppUrl } from "../../lib/whatsapp";
import { optimizeProductImageUrl } from "../../lib/images";
import { interpolate, useLanguage } from "../i18n/LanguageContext";
import { getLocalizedProduct } from "../i18n/translations";
import { DiscountNudge } from "./DiscountNudge";
import type { Product } from "./ProductsSection";
import { QtyStepper } from "./QtyStepper";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

interface CartDialogProps {
  open: boolean;
  onClose: () => void;
  order: OrderSummary<Product>;
  whatsapp: string;
  onUpdateQty: (productId: string, qty: number) => void;
  onClear: () => void;
}

const inputClass =
  "w-full rounded-md border border-[#2C1A0E]/25 bg-white px-3 py-2.5 text-base text-[#2C1A0E] outline-none focus:border-[#2D5016]";

export function CartDialog({ open, onClose, order, whatsapp, onUpdateQty, onClear }: CartDialogProps) {
  const { t, language, isRTL } = useLanguage();
  const [customer, setCustomer] = useState<CustomerDetails>({ name: "", method: "local", place: "" });
  const [showErrors, setShowErrors] = useState(false);

  const money = (amount: number) => formatSyp(amount, language);
  const nameOf = (product: Product) => getLocalizedProduct(product, language).name;
  const fee = deliveryFee(customer.method);
  const isLocal = customer.method === "local";
  const isComplete = Boolean(customer.name.trim() && customer.place.trim());
  const orderUrl = buildWhatsAppUrl(whatsapp, buildOrderMessage(order, customer, language, nameOf));

  const row = (label: string, value: string, className = "") => (
    <div className={`flex justify-between gap-3 text-sm ${className}`}>
      <span>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );

  const field = (id: "name" | "place", label: string, placeholder: string, autoComplete: string) => {
    const isMissing = showErrors && !customer[id].trim();
    return (
      <div>
        <label htmlFor={`order-${id}`} className="mb-1 block text-sm font-semibold">
          {label}
        </label>
        <input
          id={`order-${id}`}
          value={customer[id]}
          onChange={(e) => setCustomer({ ...customer, [id]: e.target.value })}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={120}
          aria-invalid={isMissing}
          className={`${inputClass} ${isMissing ? "border-[#c0392b]" : ""}`}
        />
        {isMissing && <p className="mt-1 text-xs font-semibold text-[#c0392b]">{t.cart.required}</p>}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        dir={isRTL ? "rtl" : "ltr"}
        style={{ backgroundColor: "#F4ECD8", fontFamily: isRTL ? "'Cairo', sans-serif" : "'Lato', sans-serif" }}
        className="top-auto bottom-0 block max-h-[92dvh] max-w-full translate-y-0 overflow-y-auto rounded-t-xl rounded-b-none border-none p-5 text-[#2C1A0E] sm:top-[50%] sm:bottom-auto sm:max-w-lg sm:translate-y-[-50%] sm:rounded-xl"
      >
        <DialogTitle className="mb-4 text-lg font-bold">{t.cart.title}</DialogTitle>

        {order.soldOut.length > 0 && (
          <p className="mb-3 rounded-md bg-[#c0392b]/10 px-3 py-2 text-sm text-[#96281b]">
            {interpolate(t.cart.soldOutNotice, { names: order.soldOut.map(nameOf).join("، ") })}
          </p>
        )}

        {order.lines.length === 0 ? (
          <p className="py-8 text-center text-[#6B5340]">{t.cart.empty}</p>
        ) : (
          <>
            <ul className="divide-y divide-[#2C1A0E]/10">
              {order.lines.map((line) => (
                <li key={line.product.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white">
                    {line.product.image_url && (
                      <img
                        src={optimizeProductImageUrl(line.product.image_url, 160)}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug font-semibold">{nameOf(line.product)}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#2D5016]">{money(line.total)}</p>
                  </div>
                  <QtyStepper qty={line.qty} onChange={(qty) => onUpdateQty(line.product.id, qty)} />
                </li>
              ))}
            </ul>

            <div className="mt-2">
              <DiscountNudge order={order} />
            </div>

            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-semibold">{t.cart.method}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["local", "shipping"] as const).map((method) => (
                  <label
                    key={method}
                    className={`cursor-pointer rounded-md border px-3 py-2.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#2D5016] ${
                      customer.method === method
                        ? "border-[#2D5016] bg-[#2D5016] text-[#F4ECD8]"
                        : "border-[#2C1A0E]/25 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="delivery-method"
                      className="sr-only"
                      checked={customer.method === method}
                      onChange={() => setCustomer({ ...customer, method, place: "" })}
                    />
                    <span className="block font-bold">{method === "local" ? t.cart.local : t.cart.shipping}</span>
                    <span className="block text-xs opacity-80">
                      {method === "local" ? money(LOCAL_DELIVERY_FEE) : t.cart.shippingNote}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-4 flex flex-col gap-3">
              {field("name", t.cart.name, t.cart.namePlaceholder, "name")}
              {isLocal
                ? field("place", t.cart.address, t.cart.addressPlaceholder, "street-address")
                : field("place", t.cart.city, t.cart.cityPlaceholder, "address-level2")}
            </div>

            <div className="mt-5 flex flex-col gap-1.5 rounded-md bg-[#EDE0C4] p-4">
              {row(t.cart.subtotal, money(order.subtotal))}
              {order.discountPct > 0 &&
                row(
                  interpolate(t.bulk.bulkDiscount, { pct: order.discountPct }),
                  `− ${money(order.savings)}`,
                  "font-semibold text-[#2D5016]"
                )}
              {isLocal && row(t.cart.deliveryFee, money(fee))}
              {row(t.cart.total, money(order.total + fee), "mt-1 border-t border-[#2C1A0E]/15 pt-2 text-base font-bold")}
              {order.savings > 0 && (
                <p className="rounded bg-[#2D5016] py-1.5 text-center text-sm font-bold text-[#F4ECD8]">
                  {interpolate(t.cart.saved, { amount: money(order.savings) })}
                </p>
              )}
              {!isLocal && <p className="text-xs text-[#6B5340]">{t.cart.shippingExcluded}</p>}
            </div>

            {/* A real link, not window.open: in-app browsers such as Instagram's block pop-ups. */}
            <a
              href={orderUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (isComplete) return;
                e.preventDefault();
                setShowErrors(true);
                document.getElementById(customer.name.trim() ? "order-place" : "order-name")?.focus();
              }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-[#137a3e] px-4 py-3.5 font-bold text-white"
            >
              <MessageCircle size={18} /> {t.cart.send}
            </a>
            <p className="mt-2 text-center text-xs text-[#6B5340]">{t.cart.sendHint}</p>
            <button type="button" onClick={onClear} className="mx-auto mt-3 block p-2 text-xs text-[#6B5340] underline">
              {t.cart.clear}
            </button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
