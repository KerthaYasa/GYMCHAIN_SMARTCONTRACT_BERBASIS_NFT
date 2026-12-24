// URL admin: /api/admin/dashboard, /verify-access, /resync (semua wajib role admin)
import { Router } from "express";
import { query } from "../config/database.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { requireLogin } from "../middleware/requireLogin.js";
import { getGymBalanceWei, getPlan, resolveAccess } from "../services/chainReader.js";
import { rebuildIndexFromChain, toTransactionDto } from "../services/txSyncService.js";

const router = Router();
router.use(requireLogin, requireAdmin);

router.get("/dashboard", async (_req, res) => {
  const [members, memberships, listings, revenue, recent, plan, gymBalanceWei] = await Promise.all([
    query("SELECT count(*) AS n FROM users WHERE role = 'member'"),
    query("SELECT count(*) AS total, count(*) FILTER (WHERE expires_at > now()) AS active FROM memberships"),
    query("SELECT count(*) AS n FROM listings WHERE status = 'active'"),
    query(`SELECT
             COALESCE(sum(gym_share_wei) FILTER (WHERE type IN ('BUY','RENEW')), 0) AS primary_wei,
             COALESCE(sum(gym_share_wei) FILTER (WHERE type = 'RESALE'), 0)         AS royalty_wei,
             count(*) AS tx_count,
             count(*) FILTER (WHERE type = 'RESALE') AS resale_count
           FROM transactions`),
    query(`SELECT tx_hash, type, token_id, from_address, to_address, price_wei, seller_share_wei, gym_share_wei, block_number, created_at
             FROM transactions ORDER BY block_number DESC, created_at DESC LIMIT 20`),
    getPlan(),
    getGymBalanceWei(),
  ]);

  res.json({
    summary: {
      totalMembers: Number(members.rows[0].n),
      totalMemberships: Number(memberships.rows[0].total),
      activeMemberships: Number(memberships.rows[0].active),
      activeListings: Number(listings.rows[0].n),
      transactionCount: Number(revenue.rows[0].tx_count),
      resaleCount: Number(revenue.rows[0].resale_count),
      primaryRevenueWei: revenue.rows[0].primary_wei,
      totalRoyaltyWei: revenue.rows[0].royalty_wei, // bagian 30% gym dari resale
      gymWalletBalanceWei: gymBalanceWei,
    },
    plan,
    recentTransactions: recent.rows.map(toTransactionDto),
  });
});

// Verifikasi akses: ?query=0xAlamatWallet atau ?query=12 (token ID)
router.get("/verify-access", async (req, res) => {
  res.json(await resolveAccess(req.query.query));
});

// Membangun ulang indeks database dari blockchain (memperbaiki ketidaksinkronan)
router.post("/resync", async (_req, res) => {
  res.json(await rebuildIndexFromChain());
});

export default router;
