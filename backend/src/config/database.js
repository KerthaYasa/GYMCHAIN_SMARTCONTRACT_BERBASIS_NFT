// Koneksi PostgreSQL. SEMUA query SQL di proyek ini lewat file ini
// dan memakai parameter ($1, $2, ...) sehingga aman dari SQL injection.
import pg from "pg";
import { env } from "./env.js";

// Kolom bertipe numeric/bigint dikembalikan sebagai string (aman untuk angka wei yang sangat besar).
export const pool = new pg.Pool({ connectionString: env.databaseUrl });

/** Menjalankan satu query. Contoh: await query("SELECT * FROM users WHERE email = $1", [email]) */
export function query(text, params = []) {
  return pool.query(text, params);
}

/** Menjalankan beberapa query sebagai satu kesatuan: semua berhasil, atau semua dibatalkan. */
export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
