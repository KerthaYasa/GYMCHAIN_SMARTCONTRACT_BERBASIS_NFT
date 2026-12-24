// Pengujian integrasi backend: HTTP API + PostgreSQL + blockchain Hardhat SUNGGUHAN.
//
// Prasyarat (jalankan lebih dulu, lihat README):
//   1. PostgreSQL aktif       2. "npm run node" (blockchain)      3. "npm run deploy" (kontrak BARU)
// Test ini mengirim transaksi sungguhan ke kontrak dengan akun Hardhat dan menandatangani pesan
// seperti MetaMask. Kode ID: AU = autentikasi, WL = wallet, SY = sinkronisasi/membership/marketplace/admin.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ethers } from "ethers";
import { resetAndSeed } from "../db/reset-and-seed.js";
import { getChain } from "../src/config/blockchain.js";
import { pool } from "../src/config/database.js";
import {
  advanceTime, balanceOf, contractAs, DAY, ETH, linkWallet, loginAs, newClient, rowCount, sendAndWait, ctx, startTestServer, stopTestServer, sync,
} from "./helpers.js";

let provider, contractInfo;
let signers; // akun Hardhat: [0] gym/admin, [1..4] pengguna

// ---------- Persiapan ----------

before(async () => {
  const ctx = await startTestServer();
  ({ provider, contractInfo, signers } = ctx);
  const chain = getChain();

  const minted = await chain.contract.totalMinted();
  assert.equal(minted, 0n, 'Kontrak sudah berisi data. Restart node Hardhat lalu jalankan "npm run deploy" sebelum test.');

  await resetAndSeed();
});

after(stopTestServer);

// ================= AU: AUTENTIKASI =================
describe("AU - Autentikasi dan proteksi akses", () => {
  const email = `budi.${Date.now()}@example.com`;

  it("AU-01 registrasi berhasil; password tersimpan sebagai hash", async () => {
    const res = await newClient().post("/api/auth/register", { email, name: "Budi", password: "Rahasia123" });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, "member");
    assert.equal(res.data.user.password_hash, undefined);
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE email = $1", [email]);
    assert.notEqual(rows[0].password_hash, "Rahasia123");
    assert.match(rows[0].password_hash, /^\$2[aby]\$/); // format bcrypt
  });

  it("AU-02 registrasi gagal: email sudah terdaftar (409)", async () => {
    const res = await newClient().post("/api/auth/register", { email, name: "Budi 2", password: "Rahasia123" });
    assert.equal(res.status, 409);
  });

  it("AU-03 registrasi gagal: email tidak valid, password pendek, nama kosong (400)", async () => {
    const c = newClient();
    assert.equal((await c.post("/api/auth/register", { email: "bukan-email", name: "X Y", password: "Rahasia123" })).status, 400);
    assert.equal((await c.post("/api/auth/register", { email: "a@b.com", name: "X Y", password: "pendek" })).status, 400);
    assert.equal((await c.post("/api/auth/register", { email: "a@b.com", name: " ", password: "Rahasia123" })).status, 400);
    assert.equal((await c.post("/api/auth/register", {})).status, 400);
  });

  it("AU-04 manipulasi request: mengirim role=admin saat registrasi diabaikan", async () => {
    const hackerEmail = `hacker.${Date.now()}@example.com`;
    const res = await newClient().post("/api/auth/register", { email: hackerEmail, name: "Hacker", password: "Rahasia123", role: "admin" });
    assert.equal(res.status, 201);
    const { rows } = await pool.query("SELECT role FROM users WHERE email = $1", [hackerEmail]);
    assert.equal(rows[0].role, "member");
  });

  it("AU-05 login benar: cookie httpOnly diberikan, /me mengembalikan data akun", async () => {
    const c = newClient();
    const res = await c.post("/api/auth/login", { email, password: "Rahasia123" });
    assert.equal(res.status, 200);
    const setCookie = res.headers.getSetCookie().join(";");
    assert.match(setCookie, /gymchain_token=/);
    assert.match(setCookie, /HttpOnly/i);
    const me = await c.get("/api/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, email);
  });

  it("AU-06 login salah: password salah dan email tidak ada menghasilkan pesan yang sama (401)", async () => {
    const wrongPassword = await newClient().post("/api/auth/login", { email, password: "SalahBanget1" });
    const unknownEmail = await newClient().post("/api/auth/login", { email: "tidakada@example.com", password: "Rahasia123" });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.data.error, unknownEmail.data.error);
  });

  it("AU-07 akun belum login ditolak di semua halaman yang dilindungi (401)", async () => {
    const c = newClient();
    for (const path of ["/api/auth/me", "/api/plan", "/api/membership/me", "/api/transactions/me", "/api/marketplace/listings", "/api/admin/dashboard"]) {
      assert.equal((await c.get(path)).status, 401, `${path} harus 401`);
    }
    assert.equal((await c.post("/api/transactions/sync", { txHash: "0x" + "0".repeat(64) })).status, 401);
  });

  it("AU-08 logout menghapus sesi; /me sesudahnya 401", async () => {
    const c = await loginAs(email, "Rahasia123");
    assert.equal((await c.get("/api/auth/me")).status, 200);
    assert.equal((await c.post("/api/auth/logout")).status, 200);
    assert.equal((await c.get("/api/auth/me")).status, 401);
  });

  it("AU-09 member tidak bisa mengakses endpoint admin (403)", async () => {
    const c = await loginAs("demo1@gymchain.test", "Demo1234!");
    assert.equal((await c.get("/api/admin/dashboard")).status, 403);
    assert.equal((await c.get("/api/admin/verify-access?query=1")).status, 403);
    assert.equal((await c.post("/api/admin/resync")).status, 403);
  });

  it("AU-10 login admin berhasil dan dapat membuka dashboard", async () => {
    const c = await loginAs("admin@gymchain.test", "Admin1234!");
    const me = await c.get("/api/auth/me");
    assert.equal(me.data.user.role, "admin");
    assert.equal((await c.get("/api/admin/dashboard")).status, 200);
  });

  it("AU-11 token JWT palsu atau dimanipulasi ditolak (401)", async () => {
    const c = newClient();
    c.setRawCookie("gymchain_token=bukan.token.valid");
    assert.equal((await c.get("/api/auth/me")).status, 401);
    // token yang ditandatangani dengan kunci rahasia lain
    const jwt = (await import("jsonwebtoken")).default;
    const { rows } = await pool.query("SELECT user_id FROM users WHERE role = 'admin'");
    const forged = jwt.sign({ sub: rows[0].user_id }, "kunci-palsu-milik-penyerang-123");
    c.setRawCookie(`gymchain_token=${forged}`);
    assert.equal((await c.get("/api/admin/dashboard")).status, 401);
  });

  it("AU-12 SQL injection pada email/nama tidak berhasil dan tabel tetap utuh", async () => {
    const before = await rowCount("users");
    const login = await newClient().post("/api/auth/login", { email: "' OR '1'='1", password: "' OR '1'='1" });
    assert.equal(login.status, 401);
    const reg = await newClient().post("/api/auth/register", { email: "a';DROP TABLE users;--@x.com", name: "Bobby'); DROP TABLE users;--", password: "Rahasia123" });
    assert.ok([201, 400].includes(reg.status)); // dianggap data biasa, bukan perintah SQL
    assert.ok((await rowCount("users")) >= before);
  });

  it("AU-13 JSON rusak dan URL tidak dikenal menghasilkan error terkontrol", async () => {
    const bad = await fetch(ctx.baseUrl + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: "{rusak" });
    assert.equal(bad.status, 400);
    assert.equal((await fetch(ctx.baseUrl + "/api/tidak-ada")).status, 404);
  });
});

// ================= WL: WALLET =================
describe("WL - Koneksi wallet dan tanda tangan digital", () => {
  it("WL-01 connect wallet berhasil lewat nonce + signature; wallet tersimpan huruf kecil", async () => {
    const c = await loginAs("demo1@gymchain.test", "Demo1234!");
    const res = await linkWallet(c, signers[1]);
    assert.equal(res.status, 200);
    const me = await c.get("/api/auth/me");
    assert.equal(me.data.user.walletAddress, (await signers[1].getAddress()).toLowerCase());
    const { rows } = await pool.query("SELECT address FROM wallets");
    assert.ok(rows.every((r) => r.address === r.address.toLowerCase()));
  });

  it("WL-02 signature dari wallet LAIN ditolak (mengaku alamat A, menandatangani dengan B)", async () => {
    const c = await loginAs("demo2@gymchain.test", "Demo1234!");
    const claimed = (await signers[2].getAddress()).toLowerCase();
    const nonce = await c.post("/api/wallet/nonce", { address: claimed });
    const forgedSignature = await signers[4].signMessage(nonce.data.message); // ditandatangani akun lain
    const res = await c.post("/api/wallet/verify", { address: claimed, signature: forgedSignature });
    assert.equal(res.status, 401);
    const { rows } = await pool.query("SELECT 1 FROM wallets WHERE address = $1", [claimed]);
    assert.equal(rows.length, 0);
  });

  it("WL-03 satu akun hanya boleh satu wallet (409)", async () => {
    const c = await loginAs("demo1@gymchain.test", "Demo1234!");
    const res = await c.post("/api/wallet/nonce", { address: (await signers[4].getAddress()) });
    assert.equal(res.status, 409);
  });

  it("WL-04 satu wallet tidak boleh dipakai dua akun (409)", async () => {
    const c = await loginAs("demo2@gymchain.test", "Demo1234!");
    const res = await c.post("/api/wallet/nonce", { address: (await signers[1].getAddress()) }); // sudah milik demo1
    assert.equal(res.status, 409);
  });

  it("WL-05 alamat wallet tidak valid ditolak (400)", async () => {
    const c = await loginAs("demo2@gymchain.test", "Demo1234!");
    assert.equal((await c.post("/api/wallet/nonce", { address: "0x123" })).status, 400);
    assert.equal((await c.post("/api/wallet/nonce", {})).status, 400);
  });

  it("WL-06 verify tanpa meminta nonce lebih dulu ditolak", async () => {
    const c = await loginAs("demo3@gymchain.test", "Demo1234!");
    const address = (await signers[3].getAddress()).toLowerCase();
    const res = await c.post("/api/wallet/verify", { address, signature: "0x" + "ab".repeat(65) });
    assert.equal(res.status, 400);
  });

  it("WL-07 nonce kedaluwarsa ditolak", async () => {
    const c = await loginAs("demo3@gymchain.test", "Demo1234!");
    const address = (await signers[3].getAddress()).toLowerCase();
    const nonce = await c.post("/api/wallet/nonce", { address });
    await pool.query("UPDATE wallet_nonces SET expires_at = now() - interval '1 minute'");
    const res = await c.post("/api/wallet/verify", { address, signature: await signers[3].signMessage(nonce.data.message) });
    assert.equal(res.status, 400);
  });

  it("WL-08 signature tidak bisa dipakai ulang (nonce sekali pakai)", async () => {
    const c = await loginAs("demo2@gymchain.test", "Demo1234!");
    const address = (await signers[2].getAddress()).toLowerCase();
    const nonce = await c.post("/api/wallet/nonce", { address });
    const signature = await signers[2].signMessage(nonce.data.message);
    assert.equal((await c.post("/api/wallet/verify", { address, signature })).status, 200);
    // pihak lain mencoba memakai ulang signature yang sama untuk akun demo3
    const attacker = await loginAs("demo3@gymchain.test", "Demo1234!");
    await attacker.post("/api/wallet/nonce", { address });
    const replay = await attacker.post("/api/wallet/verify", { address, signature });
    assert.notEqual(replay.status, 200);
  });
});

// ================= SY: MEMBERSHIP, MARKETPLACE, ADMIN, SINKRONISASI =================
describe("SY - Alur membership, marketplace, admin, dan sinkronisasi DB-blockchain", () => {
  let u1, u2, u3, admin; // klien HTTP
  let price, tokenId, buyReceipt, expiryAfterBuy;

  before(async () => {
    u1 = await loginAs("demo1@gymchain.test", "Demo1234!"); // wallet signers[1]
    u2 = await loginAs("demo2@gymchain.test", "Demo1234!"); // wallet signers[2]
    u3 = await loginAs("demo3@gymchain.test", "Demo1234!"); // belum punya wallet
    admin = await loginAs("admin@gymchain.test", "Admin1234!");
    price = await getChain().contract.membershipPrice();
  });

  it("SY-01 pembelian membership: sync mencatat BUY ke DB; /membership/me membaca dari kontrak", async () => {
    buyReceipt = await sendAndWait(contractAs(signers[1]).buyMembership({ value: price }));
    const res = await sync(u1, buyReceipt);
    assert.equal(res.status, 200);
    assert.equal(res.data.type, "BUY");
    tokenId = res.data.tokenId;

    const me = await u1.get("/api/membership/me");
    assert.equal(me.data.hasMembership, true);
    assert.equal(me.data.isActive, true);
    assert.equal(me.data.tokenId, tokenId);
    assert.ok(me.data.remainingDays >= 364);
    expiryAfterBuy = me.data.expiresAt;

    const { rows } = await pool.query("SELECT * FROM memberships WHERE token_id = $1", [tokenId]);
    assert.equal(rows[0].owner_address, (await signers[1].getAddress()).toLowerCase());
    const tx = await pool.query("SELECT type, gym_share_wei FROM transactions WHERE tx_hash = $1", [buyReceipt.hash.toLowerCase()]);
    assert.equal(tx.rows[0].type, "BUY");
    assert.equal(tx.rows[0].gym_share_wei, price.toString());
  });

  it("SY-02 sync hash yang sama dua kali tidak membuat data ganda", async () => {
    const before = await rowCount("transactions");
    const res = await sync(u1, buyReceipt);
    assert.equal(res.status, 200);
    assert.equal(res.data.alreadyIndexed, true);
    assert.equal(await rowCount("transactions"), before);
  });

  it("SY-03 manipulasi: mencatat transaksi milik pengguna lain ditolak (403)", async () => {
    assert.equal((await sync(u2, buyReceipt)).status, 403);
  });

  it("SY-04 akun tanpa wallet tidak bisa sync (400)", async () => {
    assert.equal((await sync(u3, buyReceipt)).status, 400);
  });

  it("SY-05 txHash tidak valid / tidak ada / bukan ke kontrak GYMCHAIN ditolak", async () => {
    assert.equal((await u1.post("/api/transactions/sync", { txHash: "bukan-hash" })).status, 400);
    assert.equal((await u1.post("/api/transactions/sync", {})).status, 400);
    assert.equal((await u1.post("/api/transactions/sync", { txHash: "0x" + "1".repeat(64) })).status, 404);
    // transfer ETH biasa antar wallet (bukan ke kontrak)
    const plain = await sendAndWait(signers[1].sendTransaction({ to: await signers[2].getAddress(), value: ETH(0.01) }));
    assert.equal((await sync(u1, plain)).status, 400);
  });

  it("SY-06 perpanjangan: expiry bertambah tepat 365 hari dan tercatat sebagai RENEW", async () => {
    const receipt = await sendAndWait(contractAs(signers[1]).renewMembership({ value: price }));
    const res = await sync(u1, receipt);
    assert.equal(res.data.type, "RENEW");
    const me = await u1.get("/api/membership/me");
    const diffDays = (new Date(me.data.expiresAt) - new Date(expiryAfterBuy)) / 1000 / DAY;
    assert.equal(diffDays, 365);
    const { rows } = await pool.query("SELECT expires_at FROM memberships WHERE token_id = $1", [tokenId]);
    assert.equal(new Date(rows[0].expires_at).toISOString(), me.data.expiresAt);
  });

  it("SY-07 listing dibuat, tercatat LIST, dan muncul di marketplace pengguna lain", async () => {
    const receipt = await sendAndWait(contractAs(signers[1]).createListing(tokenId, ETH(2)));
    assert.equal((await sync(u1, receipt)).data.type, "LIST");

    const asBuyer = await u2.get("/api/marketplace/listings");
    const listing = asBuyer.data.listings.find((l) => l.tokenId === tokenId);
    assert.ok(listing);
    assert.equal(listing.priceWei, ETH(2).toString());
    assert.equal(listing.buyable, true);
    assert.equal(listing.isMine, false);
    const asSeller = await u1.get("/api/marketplace/listings");
    assert.equal(asSeller.data.listings.find((l) => l.tokenId === tokenId).isMine, true);
  });

  it("SY-08 resale: NFT pindah, expiry sama, saldo terbagi 70:30, DB ikut diperbarui", async () => {
    // wallet u2 harus terhubung (WL-08) dan belum punya membership
    const sellerAddr = await signers[1].getAddress();
    const gymAddr = await signers[0].getAddress();
    const sellerBefore = await balanceOf(sellerAddr);
    const gymBefore = await balanceOf(gymAddr);
    const expiryBeforeSale = (await u1.get("/api/membership/me")).data.expiresAt;

    const receipt = await sendAndWait(contractAs(signers[2]).buyListing(tokenId, { value: ETH(2) }));
    assert.equal((await sync(u2, receipt)).data.type, "RESALE");

    assert.equal((await balanceOf(sellerAddr)) - sellerBefore, ETH(1.4)); // 70%
    assert.equal((await balanceOf(gymAddr)) - gymBefore, ETH(0.6)); // 30%

    // kepemilikan di blockchain dan di DB
    assert.equal((await getChain().contract.ownerOf(tokenId)).toLowerCase(), (await signers[2].getAddress()).toLowerCase());
    const m = await pool.query("SELECT owner_address, expires_at FROM memberships WHERE token_id = $1", [tokenId]);
    assert.equal(m.rows[0].owner_address, (await signers[2].getAddress()).toLowerCase());
    assert.equal(new Date(m.rows[0].expires_at).toISOString(), expiryBeforeSale); // tanggal tidak berubah

    const l = await pool.query("SELECT status, buyer_address FROM listings WHERE token_id = $1", [tokenId]);
    assert.equal(l.rows[0].status, "sold");
    const t = await pool.query("SELECT seller_share_wei, gym_share_wei FROM transactions WHERE tx_hash = $1", [receipt.hash.toLowerCase()]);
    assert.equal(t.rows[0].seller_share_wei, ETH(1.4).toString());
    assert.equal(t.rows[0].gym_share_wei, ETH(0.6).toString());

    // penjual tidak lagi punya membership; pembeli punya
    assert.equal((await u1.get("/api/membership/me")).data.hasMembership, false);
    const buyerMe = await u2.get("/api/membership/me");
    assert.equal(buyerMe.data.hasMembership, true);
    assert.equal(buyerMe.data.tokenId, tokenId);
    // listing hilang dari marketplace
    assert.equal((await u2.get("/api/marketplace/listings")).data.listings.length, 0);
    // riwayat transaksi tampil untuk penjual maupun pembeli
    for (const client of [u1, u2]) {
      const history = await client.get("/api/transactions/me");
      assert.ok(history.data.transactions.some((x) => x.type === "RESALE" && x.gymShareWei === ETH(0.6).toString()));
    }
  });

  it("SY-09 admin mengubah harga: kontrak berubah, sync hanya diterima dari admin", async () => {
    const receipt = await sendAndWait(contractAs(signers[0]).setMembershipPrice(ETH(2)));
    assert.equal((await sync(u1, receipt)).status, 403); // member tidak boleh
    assert.equal((await sync(admin, receipt)).data.type, "PRICE_UPDATE");

    const plan = await admin.get("/api/plan");
    assert.equal(plan.data.plan.priceWei, ETH(2).toString()); // dibaca dari kontrak
    const { rows } = await pool.query("SELECT price_wei FROM membership_plans");
    assert.equal(rows[0].price_wei, ETH(2).toString());
    price = ETH(2);
  });

  it("SY-10 manipulasi: wallet non-owner tidak bisa mengubah harga langsung di kontrak", async () => {
    await assert.rejects(contractAs(signers[1]).setMembershipPrice(ETH(0.0001)), /OwnableUnauthorizedAccount|revert/i);
    assert.equal(await getChain().contract.membershipPrice(), ETH(2));
  });

  it("SY-11 dashboard admin: total royalti 0,6 ETH, pendapatan awal 2 ETH, resale 1", async () => {
    const res = await admin.get("/api/admin/dashboard");
    assert.equal(res.status, 200);
    const s = res.data.summary;
    assert.equal(s.totalRoyaltyWei, ETH(0.6).toString());
    assert.equal(s.primaryRevenueWei, ETH(2).toString()); // BUY 1 ETH + RENEW 1 ETH (harga lama)
    assert.equal(s.resaleCount, 1);
    assert.equal(s.totalMemberships, 1);
    assert.equal(s.activeMemberships, 1);
    assert.ok(res.data.recentTransactions.length >= 5);
    assert.equal(res.data.plan.gymShareBps, 3000);
  });

  it("SY-12 verifikasi akses: lewat wallet, lewat token ID, wallet tanpa membership, input tidak valid", async () => {
    const byWallet = await admin.get(`/api/admin/verify-access?query=${await signers[2].getAddress()}`);
    assert.equal(byWallet.data.hasAccess, true);
    const byToken = await admin.get(`/api/admin/verify-access?query=${tokenId}`);
    assert.equal(byToken.data.hasAccess, true);
    assert.equal(byToken.data.owner, (await signers[2].getAddress()).toLowerCase());
    const none = await admin.get(`/api/admin/verify-access?query=${await signers[4].getAddress()}`);
    assert.equal(none.data.found, false);
    assert.equal(none.data.hasAccess, false);
    assert.equal((await admin.get("/api/admin/verify-access?query=9999")).data.found, false);
    assert.equal((await admin.get("/api/admin/verify-access?query=halo")).status, 400);
  });

  it("SY-13 ketidaksinkronan: DB dikosongkan, halaman membership tetap benar; resync memulihkan DB", async () => {
    const before = { tx: await rowCount("transactions"), m: await rowCount("memberships"), l: await rowCount("listings") };
    assert.ok(before.tx >= 5);

    await pool.query("DELETE FROM transactions; DELETE FROM listings; DELETE FROM memberships;");
    // status membership dibaca dari kontrak, tidak terpengaruh DB yang kosong
    assert.equal((await u2.get("/api/membership/me")).data.isActive, true);

    const res = await admin.post("/api/admin/resync");
    assert.equal(res.status, 200);
    assert.equal(await rowCount("transactions"), before.tx);
    assert.equal(await rowCount("memberships"), before.m);
    assert.equal(await rowCount("listings"), before.l);
    const m = await pool.query("SELECT owner_address FROM memberships WHERE token_id = $1", [tokenId]);
    assert.equal(m.rows[0].owner_address, (await signers[2].getAddress()).toLowerCase());
    const dash = await admin.get("/api/admin/dashboard");
    assert.equal(dash.data.summary.totalRoyaltyWei, ETH(0.6).toString());
  });

  it("SY-14 endpoint publik metadata NFT dan info kontrak", async () => {
    const meta = await fetch(`${ctx.baseUrl}/api/metadata/${tokenId}`);
    assert.equal(meta.status, 200);
    const json = await meta.json();
    assert.match(json.name, new RegExp(`#${tokenId}`));
    assert.match(json.image, /card\.svg$/);
    assert.equal((await fetch(`${ctx.baseUrl}/api/metadata/9999`)).status, 404);
    assert.equal((await fetch(`${ctx.baseUrl}/api/metadata/abc`)).status, 400);
    const info = await (await fetch(`${ctx.baseUrl}/api/contract`)).json();
    assert.equal(info.address, contractInfo.address);
    assert.ok(Array.isArray(info.abi));
    assert.equal((await fetch(`${ctx.baseUrl}/static/card.svg`)).status, 200);
    // tokenURI di kontrak menunjuk ke endpoint ini
    assert.match(await getChain().contract.tokenURI(tokenId), new RegExp(`/api/metadata/${tokenId}$`));
  });

  it("SY-15 listing basi (sisa < 30 hari) disembunyikan dari pembeli, masih tampil untuk penjual", async () => {
    // demo3 menghubungkan wallet signers[3], membeli membership (harga baru 2 ETH), melisting
    assert.equal((await linkWallet(u3, signers[3])).status, 200);
    const buy = await sendAndWait(contractAs(signers[3]).buyMembership({ value: price }));
    const t3 = (await sync(u3, buy)).data.tokenId;
    assert.equal((await sync(u3, await sendAndWait(contractAs(signers[3]).createListing(t3, ETH(1))))).data.type, "LIST");
    assert.equal((await u1.get("/api/marketplace/listings")).data.listings.some((l) => l.tokenId === t3), true);

    await advanceTime(340); // sisa ~25 hari
    assert.equal((await u1.get("/api/marketplace/listings")).data.listings.some((l) => l.tokenId === t3), false);
    const seller = (await u3.get("/api/marketplace/listings")).data.listings.find((l) => l.tokenId === t3);
    assert.ok(seller);
    assert.equal(seller.buyable, false);
    // pembelian langsung ke kontrak juga ditolak
    await assert.rejects(contractAs(signers[1]).buyListing(t3, { value: ETH(1) }), /30 hari|revert/i);
  });

  it("SY-16 membership kedaluwarsa: verifikasi akses menolak, status tidak aktif", async () => {
    await advanceTime(400); // semua membership sekarang kedaluwarsa
    const res = await admin.get(`/api/admin/verify-access?query=${await signers[3].getAddress()}`);
    assert.equal(res.data.found, true);
    assert.equal(res.data.hasAccess, false);
    assert.match(res.data.reason, /kedaluwarsa/i);
    const me = await u3.get("/api/membership/me");
    assert.equal(me.data.hasMembership, true); // NFT masih tersimpan (BR-07)
    assert.equal(me.data.isActive, false);
  });
});
