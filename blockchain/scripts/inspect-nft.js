// Memeriksa NFT dan riwayat transaksi langsung dari BLOCKCHAIN (tanpa database).
// Berguna untuk membuktikan: siapa pemilik NFT, kapan kedaluwarsa, dan bagaimana resale dibagi 70:30.
//
//   Semua NFT        :  npm run inspect
//   Satu NFT         :  Linux/macOS: TOKEN_ID=1 npm run inspect
//                       PowerShell : $env:TOKEN_ID=1; npm run inspect
//                       CMD        : set TOKEN_ID=1 && npm run inspect
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import hre from "hardhat";

const { ethers } = await hre.network.create();
const contractFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../shared/contract.json");
const { address, abi, deployBlock } = JSON.parse(fs.readFileSync(contractFile, "utf8"));
const contract = new ethers.Contract(address, abi, ethers.provider);

const eth = (wei) => ethers.formatEther(wei);
const date = (unixSeconds) => new Date(Number(unixSeconds) * 1000).toISOString().slice(0, 10);

const totalMinted = Number(await contract.totalMinted());
console.log("=== KONTRAK ===");
console.log("Alamat kontrak      :", address);
console.log("Wallet gym (owner)  :", await contract.owner());
console.log("Harga membership    :", eth(await contract.membershipPrice()), "ETH");
console.log("Total NFT dicetak   :", totalMinted);

const only = process.env.TOKEN_ID ? Number(process.env.TOKEN_ID) : null;
console.log("\n=== NFT ===");
for (let tokenId = only ?? 1; tokenId <= (only ?? totalMinted); tokenId++) {
  let info;
  try {
    info = await contract.getMembershipInfo(tokenId);
  } catch {
    console.log(`#${tokenId}  tidak ada (NFT ini belum pernah dicetak)`);
    continue;
  }
  const isCurrent = (await contract.currentTokenOf(info.tokenOwner)) === BigInt(tokenId);
  console.log(`#${tokenId}  pemilik ${info.tokenOwner}`);
  console.log(
    `     kedaluwarsa ${date(info.expiry)} | ${info.isActive ? "AKTIF, sisa " + Math.floor(Number(info.remainingSeconds) / 86400) + " hari" : "KEDALUWARSA"}` +
      ` | ${isCurrent ? "membership saat ini" : "arsip"}` +
      ` | ${info.isListed ? "DIJUAL " + eth(info.listingPrice) + " ETH" : "tidak dijual"}`
  );
}

console.log("\n=== RIWAYAT RESALE (event ListingSold) ===");
const sales = await contract.queryFilter(contract.filters.ListingSold(), deployBlock, "latest");
if (sales.length === 0) console.log("(belum ada resale)");
for (const sale of sales) {
  const a = sale.args;
  console.log(`Blok ${sale.blockNumber} | NFT #${a.tokenId} | ${a.seller} -> ${a.buyer}`);
  console.log(`     harga ${eth(a.price)} ETH = penjual ${eth(a.sellerShare)} (70%) + gym ${eth(a.gymShare)} (30%) | kedaluwarsa tetap ${date(a.expiresAt)}`);
  console.log(`     tx ${sale.transactionHash}`);
}
