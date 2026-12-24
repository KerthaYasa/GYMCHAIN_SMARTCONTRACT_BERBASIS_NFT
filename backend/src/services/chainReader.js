// Semua pembacaan data dari smart contract (gratis, tanpa gas) ada di file ini.
// Halaman yang menentukan status akses dan kepemilikan membaca dari sini, BUKAN dari database.
import { getChain } from "../config/blockchain.js";
import { HttpError } from "../config/errors.js";

const toIso = (unixSeconds) => new Date(Number(unixSeconds) * 1000).toISOString();

/** Info paket + aturan yang berlaku di kontrak. */
export async function getPlan() {
  const { contract, info } = getChain();
  const [price, duration, minResale, gymBps, owner] = await Promise.all([
    contract.membershipPrice(),
    contract.MEMBERSHIP_DURATION(),
    contract.MIN_REMAINING_FOR_RESALE(),
    contract.GYM_SHARE_BPS(),
    contract.owner(),
  ]);
  return {
    name: "Membership Tahunan",
    priceWei: price.toString(),
    durationDays: Number(duration) / 86400,
    minResaleDays: Number(minResale) / 86400,
    gymShareBps: Number(gymBps),
    gymWallet: owner.toLowerCase(),
    contractAddress: info.address,
  };
}

function toMembershipDto(tokenId, info) {
  return {
    tokenId: tokenId.toString(),
    owner: info.tokenOwner.toLowerCase(),
    expiresAt: toIso(info.expiry),
    remainingSeconds: Number(info.remainingSeconds),
    remainingDays: Math.floor(Number(info.remainingSeconds) / 86400),
    isActive: info.isActive,
    isListed: info.isListed,
    listingPriceWei: info.listingPrice.toString(),
  };
}

/** Membership "current" milik sebuah wallet, dibaca langsung dari kontrak. */
export async function getMembershipOfWallet(address) {
  const { contract } = getChain();
  const [tokenId, ownedCount] = await Promise.all([contract.currentTokenOf(address), contract.balanceOf(address)]);
  if (tokenId === 0n) return { hasMembership: false, ownedCount: Number(ownedCount) };

  const info = await contract.getMembershipInfo(tokenId);
  return { hasMembership: true, ownedCount: Number(ownedCount), ...toMembershipDto(tokenId, info) };
}

/** Status satu listing menurut kontrak (kebenaran), dipakai untuk memeriksa baris listing di database. */
export async function getListingFromChain(tokenId, minResaleSeconds) {
  const { contract } = getChain();
  const listing = await contract.listings(tokenId);
  if (!listing.active) return { active: false, buyable: false };

  const info = await contract.getMembershipInfo(tokenId);
  return {
    active: true,
    seller: listing.seller.toLowerCase(),
    priceWei: listing.price.toString(),
    expiresAt: toIso(info.expiry),
    remainingDays: Math.floor(Number(info.remainingSeconds) / 86400),
    // Dapat dibeli hanya jika sisa masa aktif masih >= minimum (BR-16)
    buyable: Number(info.remainingSeconds) >= minResaleSeconds,
  };
}

export async function getGymBalanceWei() {
  const { contract, provider } = getChain();
  return (await provider.getBalance(await contract.owner())).toString();
}

/** Verifikasi akses (BR-12). Query berupa alamat wallet (0x...) atau token ID (angka). */
export async function resolveAccess(rawQuery) {
  const { contract } = getChain();
  const text = String(rawQuery ?? "").trim();
  let tokenId;

  if (/^0x[0-9a-fA-F]{40}$/.test(text)) {
    tokenId = await contract.currentTokenOf(text);
    if (tokenId === 0n) {
      return { found: false, hasAccess: false, reason: "Wallet ini tidak memiliki membership" };
    }
  } else if (/^\d+$/.test(text)) {
    tokenId = BigInt(text);
    if (tokenId === 0n || tokenId > (await contract.totalMinted())) {
      return { found: false, hasAccess: false, reason: "Token ID tidak ditemukan" };
    }
  } else {
    throw new HttpError(400, "Isi dengan alamat wallet (0x...) atau token ID (angka)");
  }

  const info = await contract.getMembershipInfo(tokenId);
  const owner = info.tokenOwner;
  const isCurrentOfOwner = (await contract.currentTokenOf(owner)) === tokenId;
  const hasAccess = info.isActive && isCurrentOfOwner;

  let reason = "Membership aktif";
  if (!info.isActive) reason = "Membership sudah kedaluwarsa";
  else if (!isCurrentOfOwner) reason = "NFT ini bukan membership aktif milik wallet tersebut";

  return { found: true, hasAccess, reason, ...toMembershipDto(tokenId, info) };
}

/** Data untuk metadata NFT (tokenURI). Mengembalikan null jika token belum ada. */
export async function getTokenForMetadata(tokenId) {
  const { contract } = getChain();
  try {
    return toMembershipDto(tokenId, await contract.getMembershipInfo(tokenId));
  } catch {
    return null;
  }
}
