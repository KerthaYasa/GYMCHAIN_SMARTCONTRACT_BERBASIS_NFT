// Merakit aplikasi Express: middleware umum + semua route + penanganan error.
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { HttpError } from "./config/errors.js";
import adminRoutes from "./routes/admin.routes.js";
import authRoutes from "./routes/auth.routes.js";
import marketplaceRoutes from "./routes/marketplace.routes.js";
import membershipRoutes from "./routes/membership.routes.js";
import metadataRoutes from "./routes/metadata.routes.js";
import walletRoutes from "./routes/wallet.routes.js";

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.frontendOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use("/static", express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public")));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api/wallet", walletRoutes);
  app.use("/api/marketplace", marketplaceRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api", metadataRoutes);
  app.use("/api", membershipRoutes);

  app.use((_req, _res, next) => next(new HttpError(404, "URL tidak ditemukan")));

  // Penanganan error terpusat: error yang kita lempar (HttpError) tampil apa adanya,
  // error tak terduga hanya dicatat di terminal dan pengguna menerima pesan umum.
  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "Format JSON tidak valid" });
    console.error("[ERROR]", error);
    res.status(500).json({ error: "Terjadi kesalahan pada server" });
  });

  return app;
}
