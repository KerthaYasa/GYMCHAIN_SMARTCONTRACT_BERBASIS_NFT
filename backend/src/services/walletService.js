// BR-02 dan BR-03: mengaitkan wallet MetaMask dengan akun lewat tanda tangan digital.
//
// Alur:
//  1. createNonce  : backend membuat kode acak sekali pakai (nonce) dan mengirim pesan untuk ditandatangani.
//  2. (MetaMask)   : pengguna menandatangani pesan itu dengan private key wallet-nya.
//  3. verifyAndLink: backend memulihkan alamat penanda tangan dari signature. Jika sama dengan
//                    alamat yang diklaim, berarti pengguna benar-benar memegang wallet itu.
import crypto from "node:crypto";
import { ethers } from "ethers";
import { query, withTransaction } from "../config/database.js";
import { HttpError } from "../config/errors.js";

const NONCE_LIFETIME_MINUTES = 5;

/** Pesan yang ditandatangani. Dibuat ulang oleh server, jadi tidak bisa dipalsukan dari frontend. */
export function buildSignMessage(nonce, address) {
  return `GYMCHAIN: verifikasi kepemilikan wallet\n\nWallet: ${address.toLowerCase()}\nNonce: ${nonce}`;
}

function normalizeAddress(address) {
  if (typeof address !== "string" || !ethers.isAddress(address)) {
    throw new HttpError(400, "Alamat wallet tidak valid");
  }
  return address.toLowerCase();
}

export async function getWalletOfUser(userId) {
  const { rows } = await query("SELECT address, verified_at FROM wallets WHERE user_id = $1", [userId]);
  return rows[0] ?? null;
}

export async function createNonce(userId, rawAddress) {
  const address = normalizeAddress(rawAddress);

  if (await getWalletOfUser(userId)) {
    throw new HttpError(409, "Akun ini sudah terhubung ke wallet (satu akun hanya satu wallet)");
  }
  const taken = await query("SELECT 1 FROM wallets WHERE address = $1", [address]);
  if (taken.rowCount > 0) throw new HttpError(409, "Wallet ini sudah dipakai akun lain");

  const nonce = crypto.randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + NONCE_LIFETIME_MINUTES * 60 * 1000);

  // Nonce lama milik pengguna yang belum terpakai dihapus, hanya nonce terbaru yang berlaku
  await query("DELETE FROM wallet_nonces WHERE user_id = $1 AND used = false", [userId]);
  await query("INSERT INTO wallet_nonces (user_id, nonce, expires_at) VALUES ($1, $2, $3)", [
    userId,
    nonce,
    expiresAt,
  ]);

  return { nonce, message: buildSignMessage(nonce, address), expiresAt };
}

export async function verifyAndLink(userId, rawAddress, signature) {
  const address = normalizeAddress(rawAddress);
  if (typeof signature !== "string" || signature.length < 10) {
    throw new HttpError(400, "Signature tidak valid");
  }

  return withTransaction(async (db) => {
    // Kunci baris nonce agar dua request bersamaan tidak memakai nonce yang sama
    const { rows } = await db.query(
      `SELECT nonce_id, nonce FROM wallet_nonces
        WHERE user_id = $1 AND used = false AND expires_at > now()
        ORDER BY expires_at DESC LIMIT 1 FOR UPDATE`,
      [userId]
    );
    if (rows.length === 0) {
      throw new HttpError(400, "Nonce tidak ditemukan atau sudah kedaluwarsa. Ulangi proses connect wallet");
    }

    let recovered;
    try {
      recovered = ethers.verifyMessage(buildSignMessage(rows[0].nonce, address), signature);
    } catch {
      throw new HttpError(400, "Signature tidak valid");
    }
    if (recovered.toLowerCase() !== address) {
      throw new HttpError(401, "Signature tidak cocok dengan alamat wallet");
    }

    await db.query("UPDATE wallet_nonces SET used = true WHERE nonce_id = $1", [rows[0].nonce_id]);
    try {
      await db.query("INSERT INTO wallets (user_id, address) VALUES ($1, $2)", [userId, address]);
    } catch (error) {
      if (error.code === "23505") throw new HttpError(409, "Wallet atau akun ini sudah terhubung");
      throw error;
    }
    return { address };
  });
}
