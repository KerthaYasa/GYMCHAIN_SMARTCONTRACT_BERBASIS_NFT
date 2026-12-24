// URL marketplace: GET /api/marketplace/listings
import { Router } from "express";
import { query } from "../config/database.js";
import { requireLogin } from "../middleware/requireLogin.js";
import { getListingFromChain, getPlan } from "../services/chainReader.js";

const router = Router();
router.use(requireLogin);

// Daftar listing dari database, lalu DIPERIKSA ULANG ke kontrak. Yang tidak sesuai ditandai tidak dapat dibeli.
router.get("/listings", async (req, res) => {
  const plan = await getPlan();
  const me = req.user.wallet_address?.toLowerCase() ?? null;
  const { rows } = await query(
    `SELECT token_id, seller_address, created_at FROM listings WHERE status = 'active' ORDER BY created_at DESC`
  );

  const listings = [];
  for (const row of rows) {
    const chain = await getListingFromChain(row.token_id, plan.minResaleDays * 86400);
    if (!chain.active || chain.seller !== row.seller_address) continue; // database basi, abaikan
    listings.push({
      tokenId: row.token_id,
      seller: chain.seller,
      priceWei: chain.priceWei,
      expiresAt: chain.expiresAt,
      remainingDays: chain.remainingDays,
      buyable: chain.buyable,
      isMine: chain.seller === me,
      createdAt: row.created_at,
    });
  }
  // Listing yang tidak lagi memenuhi syarat 30 hari hanya terlihat oleh penjualnya
  res.json({ listings: listings.filter((l) => l.buyable || l.isMine) });
});

export default router;
