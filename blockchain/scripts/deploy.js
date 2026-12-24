// Men-deploy kontrak GymMembership ke jaringan lokal, lalu menulis alamat + ABI
// ke ../shared/contract.json supaya backend dan frontend otomatis memakai kontrak yang benar.
//
// Jalankan:  npx hardhat run scripts/deploy.js --network localhost
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import hre from "hardhat";

// Harga awal membership (ETH) dan URL dasar metadata. Bisa diubah lewat environment variable.
const INITIAL_PRICE_ETH = process.env.INITIAL_PRICE_ETH ?? "1";
const METADATA_BASE_URL = process.env.METADATA_BASE_URL ?? "http://localhost:4000/api/metadata/";

const { ethers } = await hre.network.create();

// Akun pertama Hardhat (#0) menjadi owner kontrak = wallet gym = admin
const [gymWallet] = await ethers.getSigners();
const initialPrice = ethers.parseEther(INITIAL_PRICE_ETH);

console.log("Wallet gym (deployer/owner):", gymWallet.address);
const contract = await ethers.deployContract("GymMembership", [initialPrice, METADATA_BASE_URL]);
await contract.waitForDeployment();

const address = await contract.getAddress();
const deployTx = contract.deploymentTransaction();
const receipt = await deployTx.wait();
const network = await ethers.provider.getNetwork();
const artifact = await hre.artifacts.readArtifact("GymMembership");

const output = {
  address,
  chainId: Number(network.chainId),
  gymWallet: gymWallet.address,
  deployBlock: receipt.blockNumber,
  initialPriceWei: initialPrice.toString(),
  abi: artifact.abi,
};

const outputPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../shared/contract.json");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

console.log("Kontrak GymMembership di-deploy ke:", address);
console.log("Harga awal:", INITIAL_PRICE_ETH, "ETH");
console.log("Alamat + ABI ditulis ke:", outputPath);
