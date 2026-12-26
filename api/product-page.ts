import { readFile } from "node:fs/promises";
import path from "node:path";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { findByKey, keyFromSlug, productPath } from "../src/lib/productLink.js";
import { formatSyp, usdToSyp } from "../src/lib/pricing.js";
import { setReadCache } from "./_lib/cache.js";
import { getExchange } from "./_lib/exchange.js";
import { injectMeta, shareImage } from "./_lib/page.js";
import { listProducts } from "./_lib/products.js";

const SITE_URL = "https://todo-mates-webapp.vercel.app";

/** Serves /p/<product>: the normal shop page, with the product's name, price and picture for link previews. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // vercel.json ships the built page with this function (includeFiles).
  const html = await readFile(path.join(process.cwd(), "dist", "index.html"), "utf8");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  try {
    const slug = typeof req.query.slug === "string" ? req.query.slug : "";
    const [products, { exchange }] = await Promise.all([listProducts(), getExchange()]);
    const product = findByKey(products, keyFromSlug(slug));
    setReadCache(req, res);
    if (!product) return res.status(404).send(html);

    const price = formatSyp(usdToSyp(product.price, exchange), "ar");
    return res.status(200).send(
      injectMeta(html, {
        title: `${product.nameAr || product.name} — ${product.sold_out ? "نفدت الكمية" : price} | تودو متة`,
        description: (product.descriptionAr || product.description).slice(0, 200),
        url: SITE_URL + productPath(product),
        image: shareImage(product.image_url),
      })
    );
  } catch (error) {
    // The page itself still works without the preview tags.
    console.error("PRODUCT_PAGE_ERROR", error);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(html);
  }
}
