// Titik awal backend: periksa koneksi lalu jalankan server.   Perintah: npm start
import { env } from "./config/env.js";
import { getChain } from "./config/blockchain.js";
import { pool } from "./config/database.js";
import { createApp } from "./app.js";

async function checkConnections() {
  await pool.query("SELECT 1");
  console.log("[OK] PostgreSQL terhubung");

  try {
    const { provider, info } = getChain();
    const code = await provider.getCode(info.address);
    if (code === "0x") {
      console.warn(
        "[PERINGATAN] Kontrak tidak ditemukan di blockchain. Node Hardhat mungkin di-restart.\n" +
          '             Jalankan: "npm run deploy" (folder blockchain) lalu "npm run db:reset" (folder backend).'
      );
    } else {
      console.log(`[OK] Kontrak GymMembership ditemukan di ${info.address}`);
    }
  } catch (error) {
    console.warn("[PERINGATAN] Blockchain belum siap:", error.shortMessage ?? error.message);
  }
}

await checkConnections().catch((error) => {
  console.error("[GAGAL] Tidak bisa terhubung ke database:", error.message);
  process.exit(1);
});

createApp().listen(env.port, () => console.log(`Backend berjalan di http://localhost:${env.port}`));
