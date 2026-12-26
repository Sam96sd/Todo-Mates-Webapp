interface LinkedProduct {
  id: string;
  name: string;
}

/** The first part of the id. It keeps old links working after a product is renamed. */
export function productKey(id: string): string {
  return id.split("-")[0];
}

export function productPath(product: LinkedProduct): string {
  const slug = product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 50)
    .replace(/^-+|-+$/g, "");
  return `/p/${slug ? `${slug}-` : ""}${productKey(product.id)}`;
}

export function keyFromSlug(slug: string): string | null {
  return slug.split("-").pop() || null;
}

export function keyFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/p\/([^/]+)\/?$/);
  return match ? keyFromSlug(match[1]) : null;
}

export function findByKey<T extends LinkedProduct>(products: T[], key: string | null): T | undefined {
  return key ? products.find((p) => productKey(p.id) === key) : undefined;
}
