// "Mesin waktu" untuk demo: memajukan jam blockchain lokal.
// Dipakai untuk memperlihatkan membership kedaluwarsa atau sisa masa aktif < 30 hari
// tanpa harus menunggu berbulan-bulan.
//
// Jalankan (majukan 340 hari):
//   Linux/macOS:  DAYS=340 npx hardhat run scripts/advance-time.js --network localhost
//   Windows PS :  $env:DAYS=340; npx hardhat run scripts/advance-time.js --network localhost
import hre from "hardhat";

const days = Number(process.env.DAYS ?? "1");
if (!Number.isFinite(days) || days <= 0) {
  throw new Error("Isi DAYS dengan angka positif, contoh: DAYS=340");
}

const { ethers } = await hre.network.create();
const before = (await ethers.provider.getBlock("latest")).timestamp;

await ethers.provider.send("evm_increaseTime", [Math.round(days * 24 * 60 * 60)]);
await ethers.provider.send("evm_mine", []); // buat blok baru agar waktu baru berlaku

const after = (await ethers.provider.getBlock("latest")).timestamp;
console.log(`Waktu blockchain dimajukan ${days} hari.`);
console.log("Sebelum:", new Date(before * 1000).toISOString());
console.log("Sesudah:", new Date(after * 1000).toISOString());
