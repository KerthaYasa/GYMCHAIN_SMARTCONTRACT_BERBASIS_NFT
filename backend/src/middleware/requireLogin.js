// Memastikan pengguna sudah login. Token JWT dibaca dari cookie httpOnly.
// Data pengguna dibaca ulang dari database setiap request, sehingga akun yang
// dihapus atau diubah role-nya langsung berlaku.
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { query } from "../config/database.js";
import { HttpError } from "../config/errors.js";

export async function requireLogin(req, _res, next) {
  const token = req.cookies?.[env.cookieName];
  if (!token) throw new HttpError(401, "Anda belum login");

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new HttpError(401, "Sesi tidak valid atau sudah berakhir. Silakan login ulang");
  }

  const { rows } = await query(
    `SELECT u.user_id, u.email, u.name, u.role, w.address AS wallet_address
       FROM users u LEFT JOIN wallets w ON w.user_id = u.user_id
      WHERE u.user_id = $1`,
    [payload.sub]
  );
  if (rows.length === 0) throw new HttpError(401, "Akun tidak ditemukan");

  req.user = rows[0]; // { user_id, email, name, role, wallet_address }
  next();
}
