// Info publik on-chain: GET /api/contract (alamat + ABI untuk frontend) dan
// GET /api/metadata/:tokenId (JSON yang dibaca lewat tokenURI di kontrak).
import { Router } from "express";
import { env } from "../config/env.js";
import { getChain } from "../config/blockchain.js";
import { HttpError } from "../config/errors.js";
import { getTokenForMetadata } from "../services/chainReader.js";

const router = Router();

router.get("/contract", (_req, res) => {
  const { info } = getChain();
  res.json({ address: info.address, chainId: info.chainId, gymWallet: info.gymWallet, abi: info.abi });
});

router.get("/metadata/:tokenId", async (req, res) => {
  if (!/^\d+$/.test(req.params.tokenId)) throw new HttpError(400, "Token ID tidak valid");
  const token = await getTokenForMetadata(BigInt(req.params.tokenId));
  if (!token) throw new HttpError(404, "Token tidak ditemukan");

  res.json({
    name: `GYMCHAIN Membership #${token.tokenId}`,
    description: "Membership gym tahunan dalam bentuk NFT (ERC-721). Status aktif ditentukan oleh smart contract.",
    image: `${env.publicBackendUrl}/static/card.svg`,
    attributes: [
      { trait_type: "Paket", value: "Tahunan (365 hari)" },
      { trait_type: "Kedaluwarsa", display_type: "date", value: Math.floor(new Date(token.expiresAt).getTime() / 1000) },
      { trait_type: "Status", value: token.isActive ? "Aktif" : "Kedaluwarsa" },
    ],
  });
});

export default router;
