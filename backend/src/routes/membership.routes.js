// URL membership dan riwayat: /api/plan, /api/membership/me, /api/transactions/me, /api/transactions/sync
import { Router } from "express";
import { requireLogin } from "../middleware/requireLogin.js";
import { getMembershipOfWallet, getPlan } from "../services/chainReader.js";
import { listTransactionsOfWallet, syncTransaction } from "../services/txSyncService.js";

const router = Router();
router.get("/plan", requireLogin, async (_req, res) => {
  res.json({ plan: await getPlan() });
});

// Data membership dibaca LANGSUNG dari kontrak (bukan database)
router.get("/membership/me", requireLogin, async (req, res) => {
  if (!req.user.wallet_address) return res.json({ hasWallet: false, hasMembership: false });
  res.json({ hasWallet: true, ...(await getMembershipOfWallet(req.user.wallet_address)) });
});

router.get("/transactions/me", requireLogin, async (req, res) => {
  if (!req.user.wallet_address) return res.json({ transactions: [] });
  res.json({ transactions: await listTransactionsOfWallet(req.user.wallet_address) });
});

// Frontend hanya mengirim txHash; backend memverifikasi di blockchain lalu mencatat ke database
router.post("/transactions/sync", requireLogin, async (req, res) => {
  res.json(await syncTransaction(req.user, req.body?.txHash));
});

export default router;
