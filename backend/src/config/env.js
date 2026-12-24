// Membaca konfigurasi dari file ".env" (lihat ".env.example").
// Semua pengaturan yang bisa berubah antar komputer dikumpulkan di sini.
import dotenv from "dotenv";

dotenv.config({ quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variabel ${name} belum diisi. Salin ".env.example" menjadi ".env" lalu isi nilainya.`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
  rpcUrl: process.env.RPC_URL ?? "http://127.0.0.1:8545",
  publicBackendUrl: process.env.PUBLIC_BACKEND_URL ?? "http://localhost:4000",
  cookieName: "gymchain_token",
};

if (env.jwtSecret.length < 16) {
  throw new Error("JWT_SECRET terlalu pendek (minimal 16 karakter).");
}
