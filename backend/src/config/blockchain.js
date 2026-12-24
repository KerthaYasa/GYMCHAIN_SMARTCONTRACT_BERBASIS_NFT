// Koneksi backend ke blockchain (hanya MEMBACA dan memverifikasi; backend tidak pernah mengirim transaksi).
// Alamat dan ABI kontrak dibaca dari ../shared/contract.json yang ditulis oleh skrip deploy.
// File dibaca ulang jika berubah, jadi setelah deploy ulang backend tidak perlu di-restart.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";
import { env } from "./env.js";

export const CONTRACT_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../shared/contract.json"
);

let cache = null; // { mtimeMs, info, provider, contract }

export function getChain() {
  if (!fs.existsSync(CONTRACT_FILE)) {
    throw new Error(
      'File shared/contract.json tidak ditemukan. Jalankan dulu "npm run deploy" di folder blockchain.'
    );
  }
  const { mtimeMs } = fs.statSync(CONTRACT_FILE);
  if (cache && cache.mtimeMs === mtimeMs) return cache;

  const info = JSON.parse(fs.readFileSync(CONTRACT_FILE, "utf8"));
  // cacheTimeout: -1 mematikan cache bawaan ethers (250 ms). Tanpa ini, data yang dibaca
  // sesaat setelah transaksi bisa masih data lama.
  const provider = new ethers.JsonRpcProvider(env.rpcUrl, info.chainId, {
    staticNetwork: ethers.Network.from(info.chainId),
    cacheTimeout: -1,
  });
  const contract = new ethers.Contract(info.address, info.abi, provider);
  cache = { mtimeMs, info, provider, contract };
  return cache;
}
