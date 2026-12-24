// Mencatat transaksi blockchain ke database (INSERT/UPDATE tabel transactions, memberships, listings).
//
// Prinsip keamanan: backend TIDAK percaya data kiriman frontend. Frontend hanya mengirim txHash;
// semua datanya dibaca ulang dari blockchain (receipt + event milik kontrak kita).
import { getChain } from "../config/blockchain.js";
import { query, withTransaction } from "../config/database.js";
import { HttpError } from "../config/errors.js";

const OUR_EVENTS = [
  "MembershipPurchased",
  "MembershipRenewed",
  "ListingCreated",
  "ListingCancelled",
  "ListingSold",
  "PriceUpdated",
];

const lower = (value) => String(value).toLowerCase();
const toDate = (unixSeconds) => new Date(Number(unixSeconds) * 1000);

/**
 * Menerapkan SATU event kontrak ke database. Dipakai oleh sync (satu transaksi)
 * dan rebuild (banyak event). Idempoten: tx_hash UNIQUE mencegah pencatatan ganda.
 * @returns {object|null} ringkasan, atau null jika transaksi sudah pernah dicatat
 */
async function applyEvent(db, event, meta) {
  const { name, args } = event;
  const { txHash, blockNumber, timestamp, gymWallet } = meta;

  let row; // data untuk tabel transactions
  switch (name) {
    case "MembershipPurchased":
      row = { type: "BUY", tokenId: args.tokenId, from: args.buyer, to: gymWallet, price: args.price, seller: 0n, gym: args.price };
      break;
    case "MembershipRenewed":
      row = { type: "RENEW", tokenId: args.tokenId, from: args.owner, to: gymWallet, price: args.price, seller: 0n, gym: args.price };
      break;
    case "ListingCreated":
      row = { type: "LIST", tokenId: args.tokenId, from: args.seller, to: null, price: args.price, seller: 0n, gym: 0n };
      break;
    case "ListingCancelled":
      row = { type: "CANCEL", tokenId: args.tokenId, from: args.seller, to: null, price: 0n, seller: 0n, gym: 0n };
      break;
    case "ListingSold":
      row = { type: "RESALE", tokenId: args.tokenId, from: args.seller, to: args.buyer, price: args.price, seller: args.sellerShare, gym: args.gymShare };
      break;
    case "PriceUpdated":
      row = { type: "PRICE_UPDATE", tokenId: null, from: gymWallet, to: null, price: args.newPrice, seller: 0n, gym: 0n };
      break;
    default:
      throw new HttpError(400, "Event tidak dikenali");
  }

  // Pintu idempotensi: jika tx_hash sudah ada, berhenti tanpa mengubah apa pun
  const inserted = await db.query(
    `INSERT INTO transactions
       (tx_hash, type, token_id, from_address, to_address, price_wei, seller_share_wei, gym_share_wei, block_number, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (tx_hash) DO NOTHING RETURNING transaction_id`,
    [
      txHash, row.type, row.tokenId?.toString() ?? null, lower(row.from), row.to ? lower(row.to) : null,
      row.price.toString(), row.seller.toString(), row.gym.toString(), blockNumber, timestamp,
    ]
  );
  if (inserted.rowCount === 0) return null;

  switch (name) {
    case "MembershipPurchased":
      await db.query(
        `INSERT INTO memberships (token_id, owner_address, expires_at) VALUES ($1,$2,$3)
         ON CONFLICT (token_id) DO UPDATE SET owner_address = $2, expires_at = $3, updated_at = now()`,
        [args.tokenId.toString(), lower(args.buyer), toDate(args.expiresAt)]
      );
      break;
    case "MembershipRenewed":
      await db.query("UPDATE memberships SET expires_at = $2, updated_at = now() WHERE token_id = $1", [
        args.tokenId.toString(), toDate(args.newExpiresAt),
      ]);
      break;
    case "ListingCreated":
      await db.query(
        `INSERT INTO listings (token_id, seller_address, price_wei, status, created_tx_hash, created_at)
         VALUES ($1,$2,$3,'active',$4,$5)`,
        [args.tokenId.toString(), lower(args.seller), args.price.toString(), txHash, timestamp]
      );
      break;
    case "ListingCancelled":
      await db.query(
        `UPDATE listings SET status = 'cancelled', closed_tx_hash = $2, closed_at = $3
          WHERE token_id = $1 AND status = 'active'`,
        [args.tokenId.toString(), txHash, timestamp]
      );
      break;
    case "ListingSold":
      await db.query(
        `UPDATE listings SET status = 'sold', buyer_address = $2, closed_tx_hash = $3, closed_at = $4
          WHERE token_id = $1 AND status = 'active'`,
        [args.tokenId.toString(), lower(args.buyer), txHash, timestamp]
      );
      // Tanggal kedaluwarsa tidak berubah (BR-10); hanya pemilik yang berganti
      await db.query(
        `INSERT INTO memberships (token_id, owner_address, expires_at) VALUES ($1,$2,$3)
         ON CONFLICT (token_id) DO UPDATE SET owner_address = $2, updated_at = now()`,
        [args.tokenId.toString(), lower(args.buyer), toDate(args.expiresAt)]
      );
      break;
    case "PriceUpdated":
      await db.query("UPDATE membership_plans SET price_wei = $1, updated_at = now()", [args.newPrice.toString()]);
      break;
  }
  return { type: row.type, tokenId: row.tokenId?.toString() ?? null };
}

/** Pemeriksaan: apakah pengguna ini berhak mencatat event tersebut? */
function assertUserMayRecord(user, event, txSender, gymWallet) {
  const wallet = user.wallet_address ? lower(user.wallet_address) : null;
  const { name, args } = event;

  if (name === "PriceUpdated") {
    if (user.role !== "admin") throw new HttpError(403, "Hanya admin yang boleh mencatat perubahan harga");
    if (lower(txSender) !== lower(gymWallet)) throw new HttpError(403, "Transaksi harga bukan dari wallet gym");
    return;
  }
  if (!wallet) throw new HttpError(400, "Hubungkan wallet terlebih dahulu");

  const participants = {
    MembershipPurchased: [args.buyer],
    MembershipRenewed: [args.owner],
    ListingCreated: [args.seller],
    ListingCancelled: [args.seller],
    ListingSold: [args.buyer, args.seller], // pembeli atau penjual boleh mencatat
  }[name].map(lower);

  if (!participants.includes(wallet)) {
    throw new HttpError(403, "Transaksi ini bukan milik wallet akun Anda");
  }
}

/** Dipanggil oleh POST /api/transactions/sync */
export async function syncTransaction(user, txHash) {
  if (typeof txHash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    throw new HttpError(400, "Format txHash tidak valid");
  }
  const { provider, contract, info } = getChain();

  const receipt = await provider.getTransactionReceipt(txHash);
  if (!receipt) throw new HttpError(404, "Transaksi belum ditemukan di blockchain");
  if (receipt.status !== 1) throw new HttpError(400, "Transaksi gagal di blockchain");
  if (!receipt.to || lower(receipt.to) !== lower(info.address)) {
    throw new HttpError(400, "Transaksi ini bukan untuk kontrak GYMCHAIN");
  }

  // Ambil hanya event milik KONTRAK KITA (abaikan event lain seperti Transfer ERC-721)
  const events = [];
  for (const log of receipt.logs) {
    if (lower(log.address) !== lower(info.address)) continue;
    const parsed = contract.interface.parseLog({ topics: [...log.topics], data: log.data });
    if (parsed && OUR_EVENTS.includes(parsed.name)) events.push({ name: parsed.name, args: parsed.args });
  }
  if (events.length !== 1) throw new HttpError(400, "Transaksi tidak berisi aksi GYMCHAIN yang dikenali");
  const event = events[0];

  const gymWallet = await contract.owner();
  assertUserMayRecord(user, event, receipt.from, gymWallet);

  const block = await provider.getBlock(receipt.blockNumber);
  const result = await withTransaction((db) =>
    applyEvent(db, event, {
      txHash: lower(txHash),
      blockNumber: receipt.blockNumber,
      timestamp: toDate(block.timestamp),
      gymWallet,
    })
  );
  return result
    ? { recorded: true, ...result, txHash }
    : { recorded: false, alreadyIndexed: true, txHash };
}

/**
 * Membangun ulang seluruh indeks database dari blockchain (memperbaiki ketidaksinkronan).
 * Menghapus isi tabel memberships, listings, transactions lalu memutar ulang semua event kontrak.
 */
export async function rebuildIndexFromChain() {
  const { contract, provider, info } = getChain();
  const gymWallet = await contract.owner();

  const logs = [];
  for (const name of OUR_EVENTS) {
    logs.push(...(await contract.queryFilter(contract.filters[name](), info.deployBlock, "latest")));
  }
  logs.sort((a, b) => a.blockNumber - b.blockNumber || a.index - b.index);

  const blockTimes = new Map();
  for (const log of logs) {
    if (!blockTimes.has(log.blockNumber)) {
      blockTimes.set(log.blockNumber, toDate((await provider.getBlock(log.blockNumber)).timestamp));
    }
  }
  const currentPrice = await contract.membershipPrice();

  await withTransaction(async (db) => {
    await db.query("DELETE FROM transactions");
    await db.query("DELETE FROM listings");
    await db.query("DELETE FROM memberships");
    for (const log of logs) {
      await applyEvent(db, { name: log.fragment.name, args: log.args }, {
        txHash: lower(log.transactionHash),
        blockNumber: log.blockNumber,
        timestamp: blockTimes.get(log.blockNumber),
        gymWallet,
      });
    }
    await db.query("UPDATE membership_plans SET price_wei = $1, updated_at = now()", [currentPrice.toString()]);
  });
  return { eventsReplayed: logs.length };
}

/** Riwayat transaksi sebuah wallet (SELECT dari tabel transactions). */
export async function listTransactionsOfWallet(address, limit = 50) {
  const { rows } = await query(
    `SELECT tx_hash, type, token_id, from_address, to_address, price_wei, seller_share_wei, gym_share_wei, block_number, created_at
       FROM transactions WHERE from_address = $1 OR to_address = $1
      ORDER BY block_number DESC, created_at DESC LIMIT $2`,
    [address, limit]
  );
  return rows.map(toTransactionDto);
}

export function toTransactionDto(r) {
  return {
    txHash: r.tx_hash,
    type: r.type,
    tokenId: r.token_id,
    from: r.from_address,
    to: r.to_address,
    priceWei: r.price_wei,
    sellerShareWei: r.seller_share_wei,
    gymShareWei: r.gym_share_wei,
    blockNumber: r.block_number,
    createdAt: r.created_at,
  };
}
