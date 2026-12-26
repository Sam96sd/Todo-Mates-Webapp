import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireAdmin } from "./_lib/auth.js";
import { setReadCache } from "./_lib/cache.js";
import { getExchange, saveExchangeConfig, validateConfig } from "./_lib/exchange.js";
import {
  getContactInfo,
  listDiscountTiers,
  replaceDiscountTiers,
  updateContactInfo,
} from "./_lib/settings.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === "GET") {
      const [contact, discountTiers, { exchange, admin }] = await Promise.all([
        getContactInfo(),
        listDiscountTiers(),
        getExchange(),
      ]);
      const isAdmin = setReadCache(req, res);
      return res.status(200).json({ contact, discountTiers, exchange, ...(isAdmin && { exchangeAdmin: admin }) });
    }

    if (!requireAdmin(req, res)) return;

    if (req.method === "PUT") {
      const { contact, discountTiers, exchange: exchangeInput, refreshExchange } = req.body ?? {};
      if (exchangeInput) {
        const config = validateConfig(exchangeInput);
        if (!config) return res.status(400).json({ error: "Invalid exchange settings" });
        await saveExchangeConfig(config);
      }
      let nextContact = await getContactInfo();
      let nextTiers = await listDiscountTiers();

      if (contact) {
        nextContact = await updateContactInfo({
          whatsapp: contact.whatsapp,
          instagram: contact.instagram,
          facebook: contact.facebook,
        });
      }

      if (Array.isArray(discountTiers)) {
        nextTiers = await replaceDiscountTiers(discountTiers);
      }

      const { exchange, admin } = await getExchange({ force: Boolean(refreshExchange) });
      return res
        .status(200)
        .json({ contact: nextContact, discountTiers: nextTiers, exchange, exchangeAdmin: admin });
    }

    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("POSTGRES_SETTINGS_ERROR", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
