import { useCallback, useEffect, useState } from "react";
import { findByKey, keyFromPath, productKey, productPath } from "../lib/productLink";
import type { Product } from "./components/ProductsSection";

/** Keeps the open product and the address bar (/p/...) in step, including the phone's Back button. */
export function useProductRoute(products: Product[], isReady: boolean) {
  const [key, setKey] = useState(() => keyFromPath(window.location.pathname));
  const product = findByKey(products, key);

  useEffect(() => {
    const onPopState = () => setKey(keyFromPath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const showShop = useCallback(() => {
    window.history.replaceState(null, "", "/");
    setKey(null);
    document.getElementById("products")?.scrollIntoView();
  }, []);

  // An old link to a deleted product lands on the shop.
  useEffect(() => {
    if (isReady && key && !product) showShop();
  }, [isReady, key, product, showShop]);

  const open = useCallback((next: Product) => {
    window.history.pushState({ fromShop: true }, "", productPath(next));
    setKey(productKey(next.id));
  }, []);

  const close = useCallback(() => {
    if (window.history.state?.fromShop) window.history.back();
    else showShop();
  }, [showShop]);

  return { product, open, close };
}
