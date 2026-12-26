export interface CartItem {
  productId: string;
  qty: number;
}

const STORAGE_KEY = "todo-mates-cart";
export const MAX_QTY = 99;

/** Adds, changes or (below 1) removes a product. */
export function setCartItemQty(items: CartItem[], productId: string, qty: number): CartItem[] {
  if (qty < 1) return items.filter((item) => item.productId !== productId);
  const next = { productId, qty: Math.min(qty, MAX_QTY) };
  return items.some((item) => item.productId === productId)
    ? items.map((item) => (item.productId === productId ? next : item))
    : [...items, next];
}

export function addCartItem(items: CartItem[], productId: string, qty: number): CartItem[] {
  const current = items.find((item) => item.productId === productId)?.qty ?? 0;
  return setCartItemQty(items, productId, current + qty);
}

/** Keeps only well-formed items, so an old or damaged saved cart cannot break the page. */
export function parseCart(raw: string | null): CartItem[] {
  try {
    const items = JSON.parse(raw ?? "[]");
    if (!Array.isArray(items)) return [];
    return items
      .filter((item) => typeof item?.productId === "string" && Number.isInteger(item.qty) && item.qty > 0)
      .map(({ productId, qty }) => ({ productId, qty: Math.min(qty, MAX_QTY) }));
  } catch {
    return [];
  }
}

export function loadCart(): CartItem[] {
  try {
    return parseCart(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Private browsing can refuse storage. The cart still works until the page closes.
  }
}
