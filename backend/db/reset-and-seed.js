// Mengosongkan database lalu mengisi data awal (admin, 3 akun demo, 1 paket).
// Jalankan setiap kali node Hardhat di-restart/kontrak di-deploy ulang:   npm run db:reset
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { pool } from "../src/config/database.js";
import { getChain } from "../src/config/blockchain.js";

const here = path.dirname(fileURLToPath(import.meta.url));

// Akun demo. Password ini HANYA untuk demo lokal.
export const SEED_USERS = [
  { email: "admin@gymchain.test", name: "Admin Gym", password: "Admin1234!", role: "admin" },
  { email: "demo1@gymchain.test", name: "Demo Satu", password: "Demo1234!", role: "member" },
  { email: "demo2@gymchain.test", name: "Demo Dua", password: "Demo1234!", role: "member" },
  { email: "demo3@gymchain.test", name: "Demo Tiga", password: "Demo1234!", role: "member" },
];

export async function resetAndSeed() {
  await pool.query(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));

  for (const user of SEED_USERS) {
    await pool.query("INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,$4)", [
      user.email, user.name, await bcrypt.hash(user.password, 10), user.role,
    ]);
  }

  // Harga paket diambil dari kontrak jika sudah di-deploy; jika belum, default 1 ETH
  let priceWei = "1000000000000000000";
  try {
    priceWei = (await getChain().contract.membershipPrice()).toString();
  } catch {
    console.warn("Kontrak belum di-deploy; memakai harga default 1 ETH untuk tabel membership_plans.");
  }
  await pool.query(
    "INSERT INTO membership_plans (name, duration_days, price_wei, royalty_bps) VALUES ('Membership Tahunan', 365, $1, 3000)",
    [priceWei]
  );
}

// Dijalankan langsung (npm run db:reset), bukan saat di-import oleh test
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await resetAndSeed();
  console.log("Database direset dan diisi data awal.");
  console.log("Akun demo:");
  for (const u of SEED_USERS) console.log(`  ${u.role.padEnd(6)} ${u.email}  /  ${u.password}`);
  await pool.end();
}
