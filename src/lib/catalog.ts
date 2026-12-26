export type SortKey = "default" | "price-asc" | "price-desc";

interface CatalogProduct {
  name: string;
  description: string;
  nameAr?: string;
  descriptionAr?: string;
  price: number;
  category: string;
  sold_out?: boolean;
}

/** Makes the usual Arabic spelling variants match: أ/إ/آ = ا, ة = ه, ى = ي, and no diacritics. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

export interface CatalogView {
  category: string;
  query: string;
  sort: SortKey;
  inStockOnly: boolean;
}

/** What a buyer sees: products in stock always come before sold-out ones. */
export function viewCatalog<T extends CatalogProduct>(products: T[], view: CatalogView): T[] {
  const words = normalizeText(view.query).split(/\s+/).filter(Boolean);
  const visible = products.filter((p) => {
    if (view.category !== "all" && p.category !== view.category) return false;
    if (view.inStockOnly && p.sold_out) return false;
    const text = normalizeText([p.name, p.nameAr, p.description, p.descriptionAr].filter(Boolean).join(" "));
    return words.every((word) => text.includes(word));
  });
  const direction = view.sort === "price-asc" ? 1 : view.sort === "price-desc" ? -1 : 0;
  // Array.sort is stable, so the owner's own order is kept inside each group.
  return visible.sort(
    (a, b) => Number(a.sold_out ?? false) - Number(b.sold_out ?? false) || direction * (a.price - b.price)
  );
}
