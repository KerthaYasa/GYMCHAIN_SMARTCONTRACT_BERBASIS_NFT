// Mencetak saldo ETH dan status membership semua akun demo Hardhat.
// Dipakai untuk membuktikan pembagian 70:30: jalankan SEBELUM dan SESUDAH resale.
//
// Jalankan:  npx hardhat run scripts/check-balances.js --network localhost
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import hre from "hardhat";

const { ethers } = await hre.network.create();

const contractFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../shared/contract.json");
const { address, abi } = JSON.parse(fs.readFileSync(contractFile, "utf8"));
const contract = new ethers.Contract(address, abi, ethers.provider);

const roles = ["GYM / ADMIN", "Demo 1", "Demo 2", "Demo 3", "Demo 4"];
const signers = (await ethers.getSigners()).slice(0, roles.length);

console.log("Kontrak:", address);
console.log("Total NFT dicetak:", (await contract.totalMinted()).toString());
console.log("Saldo kontrak (harus 0):", ethers.formatEther(await ethers.provider.getBalance(address)), "ETH\n");

for (let i = 0; i < signers.length; i++) {
  const wallet = signers[i].address;
  const balance = ethers.formatEther(await ethers.provider.getBalance(wallet));
  const tokenId = await contract.currentTokenOf(wallet);
  let status = "tidak punya membership";
  if (tokenId !== 0n) {
    const info = await contract.getMembershipInfo(tokenId);
    const expiry = new Date(Number(info.expiry) * 1000).toISOString().slice(0, 10);
    status = `token #${tokenId}, ${info.isActive ? "AKTIF" : "KEDALUWARSA"}, expired ${expiry}`;
  }
  console.log(`${roles[i].padEnd(12)} ${wallet}\n             saldo ${balance} ETH | ${status}`);
}
