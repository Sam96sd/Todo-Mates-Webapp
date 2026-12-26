import { useState } from "react";
import { Check, Share2, ShoppingCart } from "lucide-react";
import { optimizeProductImageUrl } from "../../lib/images";
import { formatSyp, usdToSyp, type PublicExchange } from "../../lib/pricing";
import { productPath } from "../../lib/productLink";
import { useLanguage } from "../i18n/LanguageContext";
import { getLocalizedProduct } from "../i18n/translations";
import type { Product } from "./ProductsSection";
import { QtyStepper } from "./QtyStepper";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

interface ProductDialogProps {
  product: Product | undefined;
  exchange: PublicExchange | null;
  cartQty: number;
  onSetQty: (productId: string, qty: number) => void;
  onCheckout: () => void;
  onClose: () => void;
}

/** The product's own page: it has its own address (/p/...) and opens over the shop. */
export function ProductDialog({ product, exchange, cartQty, onSetQty, onCheckout, onClose }: ProductDialogProps) {
  const { t, language, isRTL } = useLanguage();
  const [isCopied, setIsCopied] = useState(false);
  if (!product) return null;
  const localized = getLocalizedProduct(product, language);

  const share = async () => {
    const url = window.location.origin + productPath(product);
    try {
      if (navigator.share) {
        await navigator.share({ title: localized.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setIsCopied(true);
        window.setTimeout(() => setIsCopied(false), 2000);
      }
    } catch (error) {
      // Closing the phone's share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) window.prompt(t.products.copyLink, url);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        dir={isRTL ? "rtl" : "ltr"}
        style={{ backgroundColor: "#F4ECD8", fontFamily: isRTL ? "'Cairo', sans-serif" : "'Lato', sans-serif" }}
        className="block max-h-[92dvh] overflow-y-auto border-none p-5 text-[#2C1A0E] sm:max-w-3xl sm:p-6"
      >
        <div className="mt-6 grid gap-5 sm:mt-2 sm:grid-cols-2">
          <div className="flex min-h-56 items-center justify-center self-start rounded-lg bg-white p-3">
            {product.image_url && (
              <img
                src={optimizeProductImageUrl(product.image_url, 1200)}
                alt={localized.name}
                className="max-h-[42dvh] max-w-full object-contain sm:max-h-[60dvh]"
              />
            )}
          </div>
          <div className="flex flex-col">
            <p className="text-xs text-[#B85C38]">{t.products.categories[product.category]}</p>
            <DialogTitle className="mt-1 text-xl leading-snug font-bold">{localized.name}</DialogTitle>
            <p className="mt-2 text-xl font-bold text-[#2D5016]">
              {exchange ? formatSyp(usdToSyp(product.price, exchange), language) : "—"}
            </p>
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-[#6B5340]">{localized.description}</p>

            <div className="mt-5 flex flex-col gap-3">
              {product.sold_out ? (
                <p className="rounded-md bg-[#c0392b]/10 py-3 text-center font-bold text-[#96281b]">{t.products.soldOut}</p>
              ) : cartQty === 0 ? (
                <button
                  type="button"
                  onClick={() => onSetQty(product.id, 1)}
                  className="flex items-center justify-center gap-2 rounded-md bg-[#A34E2D] py-3 font-bold text-white"
                >
                  <ShoppingCart size={17} /> {t.bulk.addToOrder}
                </button>
              ) : (
                <>
                  <QtyStepper qty={cartQty} onChange={(qty) => onSetQty(product.id, qty)} />
                  <button type="button" onClick={onCheckout} className="rounded-md bg-[#2D5016] py-3 font-bold text-[#F4ECD8]">
                    {t.cart.checkout}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={share}
                className="flex items-center justify-center gap-2 rounded-md border border-[#2C1A0E]/25 py-2.5 text-sm text-[#6B5340]"
              >
                {isCopied ? <Check size={15} /> : <Share2 size={15} />}
                {isCopied ? t.products.linkCopied : t.products.share}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
