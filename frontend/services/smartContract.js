// SEMUA pengiriman transaksi ke SMART CONTRACT ada di file ini.
// Setiap fungsi memunculkan pop-up MetaMask, menunggu transaksi masuk blok, lalu mengembalikan txHash.
import { Contract } from "ethers";
import { backendApi } from "./backendApi";
import { getSigner } from "./metamask";

let cachedContractInfo = null;

/** Alamat + ABI kontrak diambil dari backend (yang membacanya dari shared/contract.json). */
export async function getContractInfo() {
  cachedContractInfo ??= await backendApi.getContractInfo();
  return cachedContractInfo;
}

/** Mengirim satu transaksi ke kontrak. valueWei = ETH yang dikirim bersama transaksi (msg.value di kontrak). */
async function sendTransactionToContract(functionName, args, valueWei) {
  const info = await getContractInfo();
  const contract = new Contract(info.address, info.abi, await getSigner());
  const overrides = valueWei === undefined ? {} : { value: valueWei };
  const transaction = await contract[functionName](...args, overrides);
  const receipt = await transaction.wait();
  return receipt.hash;
}

export const buyMembership = (priceWei) => sendTransactionToContract("buyMembership", [], priceWei); // BR-05
export const renewMembership = (priceWei) => sendTransactionToContract("renewMembership", [], priceWei); // BR-06
export const createListing = (tokenId, priceWei) => sendTransactionToContract("createListing", [tokenId, priceWei]); // BR-08
export const cancelListing = (tokenId) => sendTransactionToContract("cancelListing", [tokenId]);
export const buyListing = (tokenId, priceWei) => sendTransactionToContract("buyListing", [tokenId], priceWei); // BR-09..11
export const setMembershipPrice = (priceWei) => sendTransactionToContract("setMembershipPrice", [priceWei]); // BR-12 (owner)

/** Mengubah error teknis menjadi pesan yang mudah dipahami. */
export function toFriendlyErrorMessage(error) {
  if (error?.code === "ACTION_REJECTED" || error?.code === 4001 || /user rejected|user denied/i.test(error?.message ?? "")) {
    return "Transaksi dibatalkan di MetaMask.";
  }
  if (error?.code === "INSUFFICIENT_FUNDS") return "Saldo ETH tidak cukup.";
  return error?.reason || error?.shortMessage || error?.message || "Terjadi kesalahan";
}
