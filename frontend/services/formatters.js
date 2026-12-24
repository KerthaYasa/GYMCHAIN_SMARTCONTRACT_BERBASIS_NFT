// Fungsi pengubah tampilan: ETH, alamat wallet, tanggal. Tidak ada logika bisnis di sini.
import { formatEther, parseEther } from "ethers";

/**
 * "1400000000000000000" (wei) -> "1.4" (ETH).
 * maxDecimals membatasi angka di belakang koma (dipotong, bukan dibulatkan).
 * Biarkan kosong untuk nilai transaksi yang harus tepat.
 */
export function formatEth(wei, maxDecimals = 18) {
  if (wei === undefined || wei === null) return "-";
  let text = formatEther(BigInt(wei));
  if (text.includes(".")) {
    const [whole, fraction] = text.split(".");
    text = `${whole}.${fraction.slice(0, maxDecimals)}`;
    text = text.replace(/0+$/, "").replace(/\.$/, "");
  }
  return text;
}

/** Saldo dengan pemisah ribuan agar mudah dibaca: 9998.4999 -> "9,998.4999". */
export function formatEthReadable(wei, maxDecimals = 4) {
  const text = formatEth(wei, maxDecimals);
  const [whole, fraction] = text.split(".");
  const withSeparator = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${withSeparator}.${fraction}` : withSeparator;
}

/** "0.5" -> 500000000000000000n. Mengembalikan null jika input tidak valid atau <= 0. */
export function parseEthInput(text) {
  try {
    const value = parseEther(String(text).trim());
    return value > 0n ? value : null;
  } catch {
    return null;
  }
}

export const shortAddress = (address) => (address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "-");

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-";

export const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "-";

/** Pembagian resale untuk pratinjau: gym dibulatkan ke bawah, penjual sisanya (sama dengan kontrak). */
export function splitResale(priceWei, gymShareBps) {
  const gym = (BigInt(priceWei) * BigInt(gymShareBps)) / 10000n;
  return { gym, seller: BigInt(priceWei) - gym };
}

/** Nama jenis transaksi untuk tabel riwayat. */
export const TRANSACTION_LABELS = {
  BUY: "Beli membership",
  RENEW: "Perpanjang",
  LIST: "Buat listing",
  CANCEL: "Batalkan listing",
  RESALE: "Resale",
  PRICE_UPDATE: "Ubah harga",
};
