import type { MouseEvent, ReactNode } from "react";
import { ShoppingCart } from "lucide-react";
import { optimizeProductImageUrl } from "../../lib/images";
import { formatSyp, usdToSyp, type PublicExchange } from "../../lib/pricing";
import { productPath } from "../../lib/productLink";
import { useLanguage } from "../i18n/LanguageContext";
import { getLocalizedProduct } from "../i18n/translations";
import type { Category, Product } from "./ProductsSection";
import { QtyStepper } from "./QtyStepper";

const categoryEmoji: Record<Category, string> = { mate: "🌿", bombilla: "🥤", gourd: "🫙", other: "📦" };

interface ProductCardProps {
  product: Product;
  exchange: PublicExchange | null;
  cartQty: number;
  onSetQty: (productId: string, qty: number) => void;
  onOpen: (product: Product) => void;
  isAdmin: boolean;
  /** Admin only: a click on the picture switches between sold out and in stock. */
  onToggleSoldOut: () => void;
  isToggling: boolean;
  children?: ReactNode;
}

export function ProductCard({
  product,
  exchange,
  cartQty,
  onSetQty,
  onOpen,
  isAdmin,
  onToggleSoldOut,
  isToggling,
  children,
}: ProductCardProps) {
  const { t, language } = useLanguage();
  const localized = getLocalizedProduct(product, language);
  const href = productPath(product);

  const open = (e: MouseEvent) => {
    // Ctrl/Cmd/Shift clicks still open the product's address in a new tab.
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    onOpen(product);
  };

  const picture = (
    <>
      {product.image_url ? (
        <img
          src={optimizeProductImageUrl(product.image_url, 600)}
          alt={localized.name}
          loading="lazy"
          decoding="async"
          className={`max-h-full max-w-full object-contain ${product.sold_out ? "opacity-60 grayscale-[0.4]" : ""}`}
        />
      ) : (
        <span className="text-6xl">{categoryEmoji[product.category]}</span>
      )}
      {product.sold_out && (
        <span className="absolute start-2 top-2 rounded bg-[#c0392b] px-2 py-0.5 text-[0.7rem] font-bold text-white">
          {t.products.soldOut}
        </span>
      )}
    </>
  );
  const pictureClass = `relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[#2C1A0E]/10 sm:h-52 ${
    product.image_url ? "bg-white p-2 sm:p-3" : "bg-[#2D5016]"
  }`;
  const toggleLabel = product.sold_out ? t.products.markInStock : t.products.markSoldOut;

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-[#2C1A0E]/12 bg-[#EDE0C4] shadow-sm transition-shadow hover:shadow-md">
      {isAdmin ? (
        <button
          type="button"
          onClick={onToggleSoldOut}
          aria-label={toggleLabel}
          title={toggleLabel}
          className={`${pictureClass} ${isToggling ? "opacity-60" : ""}`}
        >
          {picture}
        </button>
      ) : (
        <a href={href} onClick={open} tabIndex={-1} aria-hidden="true" className={pictureClass}>
          {picture}
        </a>
      )}

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-[0.92rem] leading-snug font-semibold text-[#2C1A0E] sm:text-[1.05rem]">
          <a href={href} onClick={open} className="line-clamp-2 hover:underline">
            {localized.name}
          </a>
        </h3>
        <p className="mt-1 line-clamp-2 text-[0.78rem] leading-relaxed text-[#6B5340] sm:text-[0.85rem]">
          {localized.description}
        </p>
        <div className="mt-auto pt-2.5">
          <p className="mb-2 font-bold whitespace-nowrap text-[#2D5016] sm:text-lg">
            {exchange ? formatSyp(usdToSyp(product.price, exchange), language) : "—"}
            {isAdmin && <bdi className="ms-2 text-xs font-semibold text-[#6B5340]">${product.price}</bdi>}
          </p>
          {product.sold_out ? (
            <p className="flex h-9 items-center justify-center rounded-md bg-[#2C1A0E]/8 text-[0.8rem] text-[#6B5340]">
              {t.products.soldOut}
            </p>
          ) : cartQty > 0 ? (
            <QtyStepper qty={cartQty} onChange={(qty) => onSetQty(product.id, qty)} />
          ) : (
            <button
              type="button"
              onClick={() => onSetQty(product.id, 1)}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-[#A34E2D] text-[0.82rem] font-bold text-white"
            >
              <ShoppingCart size={14} /> {t.bulk.addToOrder}
            </button>
          )}
        </div>
        {children}
      </div>
    </article>
  );
}
