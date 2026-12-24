// URL wallet: /api/wallet/nonce dan /api/wallet/verify
import { Router } from "express";
import { requireLogin } from "../middleware/requireLogin.js";
import { createNonce, verifyAndLink } from "../services/walletService.js";

const router = Router();
router.use(requireLogin);

// Langkah 1: minta pesan + nonce untuk ditandatangani
router.post("/nonce", async (req, res) => {
  const { message, expiresAt } = await createNonce(req.user.user_id, req.body?.address);
  res.json({ message, expiresAt });
});

// Langkah 2: kirim signature, backend verifikasi lalu menyimpan wallet
router.post("/verify", async (req, res) => {
  const { address } = await verifyAndLink(req.user.user_id, req.body?.address, req.body?.signature);
  res.json({ walletAddress: address });
});

export default router;
