// Registrasi, login, dan pembuatan token. Query ke tabel "users" ada di file ini.
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { query } from "../config/database.js";
import { HttpError } from "../config/errors.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Bentuk data pengguna yang aman dikirim ke frontend (TANPA password hash). */
export function toPublicUser(row) {
  return {
    userId: row.user_id,
    email: row.email,
    name: row.name,
    role: row.role,
    walletAddress: row.wallet_address ?? null,
  };
}

/** BR-01: membuat akun. Role SELALU 'member' (role admin hanya dibuat lewat seed database). */
export async function registerUser({ email, name, password }) {
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  const cleanName = String(name ?? "").trim();
  const pass = String(password ?? "");

  if (!EMAIL_PATTERN.test(cleanEmail)) throw new HttpError(400, "Format email tidak valid");
  if (cleanName.length < 2) throw new HttpError(400, "Nama minimal 2 karakter");
  if (cleanName.length > 100) throw new HttpError(400, "Nama maksimal 100 karakter");
  if (pass.length < 8) throw new HttpError(400, "Password minimal 8 karakter");

  const passwordHash = await bcrypt.hash(pass, 10);
  try {
    const { rows } = await query(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, $2, $3, 'member') RETURNING user_id, email, name, role`,
      [cleanEmail, cleanName, passwordHash]
    );
    return toPublicUser(rows[0]);
  } catch (error) {
    if (error.code === "23505") throw new HttpError(409, "Email sudah terdaftar"); // UNIQUE violation
    throw error;
  }
}

/** Login. Pesan error sengaja sama untuk "email tidak ada" dan "password salah". */
export async function loginUser({ email, password }) {
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  const { rows } = await query(
    `SELECT u.user_id, u.email, u.name, u.role, u.password_hash, w.address AS wallet_address
       FROM users u LEFT JOIN wallets w ON w.user_id = u.user_id
      WHERE u.email = $1`,
    [cleanEmail]
  );
  const row = rows[0];
  const passwordOk = row ? await bcrypt.compare(String(password ?? ""), row.password_hash) : false;
  if (!passwordOk) throw new HttpError(401, "Email atau password salah");

  const token = jwt.sign({ sub: row.user_id }, env.jwtSecret, { expiresIn: "8h" });
  return { user: toPublicUser(row), token };
}
