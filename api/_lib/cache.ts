import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isAdminAuthorized } from "./auth.js";

/**
 * Visitors get a copy from Vercel's edge for a minute; the admin always reads the database.
 * Returns true when the request comes from the admin.
 */
export function setReadCache(req: VercelRequest, res: VercelResponse): boolean {
  const isAdmin = isAdminAuthorized(req);
  const isPrivate = isAdmin || Boolean(req.headers.authorization) || "admin" in req.query;
  res.setHeader(
    "Cache-Control",
    isPrivate ? "private, no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=600"
  );
  return isAdmin;
}
