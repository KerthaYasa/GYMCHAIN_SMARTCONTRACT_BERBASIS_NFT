// Pengujian edge case backend: permintaan bersamaan, ketidaksinkronan DB-blockchain,
// transaksi gagal, input aneh, dan perubahan hak akses. Dijalankan SETELAH api.test.js (urutan abjad).
// Kode ID: ED = Edge case / security. Memakai akun Hardhat #5 sampai #8 (belum dipakai api.test.js).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import { resetAndSeed } from "../db/reset-and-seed.js";
import { getChain } from "../src/config/blockchain.js";
import { pool } from "../src/config/database.js";
import {
  balanceOf, contractAs, ctx, ETH, linkWallet, loginAs, newClient, rowCount, sendAndWait, startTestServer, stopTestServer, sync,
} from "./helpers.js";

const blockchainDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../blockchain");
let price, admin;

/** Membuat akun baru + login + menghubungkan wallet (alur nyata lewat API). */
async function makeMember(tag, signer) {
  const email = `${tag}.${Date.now()}@example.com`;
  const register = await newClient().post("/api/auth/register", { email, name: `${tag} user`, password: "Rahasia123" });
  assert.equal(register.status, 201);
  const client = await loginAs(email, "Rahasia123");
  if (signer) assert.equal((await linkWallet(client, signer)).status, 200);
  return client;
}

before(async () => {
  await startTestServer();
  await resetAndSeed();
  price = await getChain().contract.membershipPrice();
  admin = await loginAs("admin@gymchain.test", "Admin1234!");
});
after(stopTestServer);

describe("ED - Edge case, konkurensi, dan ketidaksinkronan", () => {
  let a, c; // klien member A (wallet #5) dan C (wallet #7)
  let tokenA;

  it("ED-01 sync hash yang sama dikirim 8 kali BERSAMAAN: hanya satu baris tercatat, tidak ada error", async () => {
    a = await makeMember("anggota-a", ctx.signers[5]);
    const receipt = await sendAndWait(contractAs(ctx.signers[5]).buyMembership({ value: price }));
    const results = await Promise.all(Array.from({ length: 8 }, () => sync(a, receipt)));

    assert.ok(results.every((r) => r.status === 200), JSON.stringify(results.map((r) => r.status)));
    assert.equal(results.filter((r) => r.data.recorded === true).length, 1);
    const { rows } = await pool.query("SELECT count(*) AS n FROM transactions WHERE tx_hash = $1", [receipt.hash.toLowerCase()]);
    assert.equal(Number(rows[0].n), 1);
    tokenA = results.find((r) => r.data.recorded).data.tokenId;
  });

  it("ED-02 verifikasi wallet dengan nonce & signature yang sama dikirim 5 kali BERSAMAAN: hanya satu berhasil", async () => {
    const b = await makeMember("anggota-b");
    const address = (await ctx.signers[6].getAddress()).toLowerCase();
    const nonce = await b.post("/api/wallet/nonce", { address });
    const signature = await ctx.signers[6].signMessage(nonce.data.message);
    const results = await Promise.all(Array.from({ length: 5 }, () => b.post("/api/wallet/verify", { address, signature })));

    assert.equal(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results.map((r) => r.status)));
    assert.ok(results.every((r) => r.status < 500));
    const { rows } = await pool.query("SELECT count(*) AS n FROM wallets WHERE address = $1", [address]);
    assert.equal(Number(rows[0].n), 1);
  });

  it("ED-03 listing dibatalkan di blockchain tanpa sync: marketplace tidak menampilkannya; resync memperbaiki DB", async () => {
    await sync(a, await sendAndWait(contractAs(ctx.signers[5]).createListing(tokenA, ETH(1))));
    c = await makeMember("anggota-c", ctx.signers[7]);
    assert.equal((await c.get("/api/marketplace/listings")).data.listings.some((l) => l.tokenId === tokenA), true);

    await sendAndWait(contractAs(ctx.signers[5]).cancelListing(tokenA)); // TIDAK di-sync
    const stale = await pool.query("SELECT status FROM listings WHERE token_id = $1", [tokenA]);
    assert.equal(stale.rows[0].status, "active"); // database basi
    assert.equal((await c.get("/api/marketplace/listings")).data.listings.some((l) => l.tokenId === tokenA), false); // blockchain menang

    await admin.post("/api/admin/resync");
    const fixed = await pool.query("SELECT status FROM listings WHERE token_id = $1", [tokenA]);
    assert.equal(fixed.rows[0].status, "cancelled");
  });

  it("ED-04 penjualan di blockchain tanpa sync: status akses, kepemilikan, dan marketplace tetap benar", async () => {
    await sync(a, await sendAndWait(contractAs(ctx.signers[5]).createListing(tokenA, ETH(1))));
    const sale = await sendAndWait(contractAs(ctx.signers[7]).buyListing(tokenA, { value: ETH(1) })); // TIDAK di-sync

    const dbOwner = await pool.query("SELECT owner_address FROM memberships WHERE token_id = $1", [tokenA]);
    assert.equal(dbOwner.rows[0].owner_address, (await ctx.signers[5].getAddress()).toLowerCase()); // DB masih pemilik lama

    assert.equal((await c.get("/api/membership/me")).data.hasMembership, true); // pembeli: benar
    assert.equal((await a.get("/api/membership/me")).data.hasMembership, false); // penjual: benar
    const access = await admin.get(`/api/admin/verify-access?query=${await ctx.signers[7].getAddress()}`);
    assert.equal(access.data.hasAccess, true);
    assert.equal((await c.get("/api/marketplace/listings")).data.listings.length, 0);

    assert.equal((await sync(a, sale)).data.type, "RESALE"); // penjual juga boleh mencatat
    const fixed = await pool.query("SELECT owner_address FROM memberships WHERE token_id = $1", [tokenA]);
    assert.equal(fixed.rows[0].owner_address, (await ctx.signers[7].getAddress()).toLowerCase());
  });

  it("ED-05 transaksi yang GAGAL di blockchain (revert) tidak bisa dicatat dan tidak mengubah DB", async () => {
    const d = await makeMember("anggota-d", ctx.signers[8]);
    const iface = getChain().contract.interface;
    // Node Hardhat menolak transaksi yang pasti gagal sebelum masuk blok, jadi automine dimatikan
    // sebentar agar transaksi gagal benar-benar tertambang (status 0), seperti di jaringan sungguhan.
    await ctx.provider.send("evm_setAutomine", [false]);
    let failing;
    try {
      failing = await ctx.signers[8].sendTransaction({
        to: ctx.contractInfo.address,
        data: iface.encodeFunctionData("buyMembership"),
        value: 1n, // salah: harus sama dengan harga
        gasLimit: 300000,
      });
      await ctx.provider.send("evm_mine", []);
    } finally {
      await ctx.provider.send("evm_setAutomine", [true]);
    }
    assert.equal((await ctx.provider.getTransactionReceipt(failing.hash)).status, 0);
    const before = await rowCount("transactions");

    const res = await d.post("/api/transactions/sync", { txHash: failing.hash });
    assert.equal(res.status, 400);
    assert.match(res.data.error, /gagal/i);
    assert.equal(await rowCount("transactions"), before);
  });

  it("ED-06 input bertipe aneh tidak pernah menyebabkan error 500", async () => {
    const weird = [null, 123, [], {}, ["0x1"], { a: 1 }, true, "' OR 1=1 --", "x".repeat(5000)];
    for (const value of weird) {
      const sync = await a.post("/api/transactions/sync", { txHash: value });
      const nonce = await a.post("/api/wallet/nonce", { address: value });
      const login = await newClient().post("/api/auth/login", { email: value, password: value });
      const register = await newClient().post("/api/auth/register", { email: value, name: value, password: value });
      const access = await admin.get(`/api/admin/verify-access?query=${encodeURIComponent(JSON.stringify(value))}`);
      for (const r of [sync, nonce, login, register]) {
        assert.ok(r.status >= 400 && r.status < 500, `input ${JSON.stringify(value)?.slice(0, 30)} menghasilkan status ${r.status}`);
      }
      // Pencarian akses: "123" adalah token ID yang sah (hasilnya "tidak ditemukan", 200). Yang penting: tidak pernah 500.
      assert.ok(access.status < 500, `verify-access untuk ${JSON.stringify(value)?.slice(0, 30)} menghasilkan ${access.status}`);
    }
  });

  it("ED-07 role dibaca dari database di setiap request: admin yang diturunkan langsung kehilangan akses", async () => {
    const tempAdmin = await loginAs("admin@gymchain.test", "Admin1234!");
    assert.equal((await tempAdmin.get("/api/admin/dashboard")).status, 200);
    await pool.query("UPDATE users SET role = 'member' WHERE email = 'admin@gymchain.test'");
    try {
      assert.equal((await tempAdmin.get("/api/admin/dashboard")).status, 403);
    } finally {
      await pool.query("UPDATE users SET role = 'admin' WHERE email = 'admin@gymchain.test'");
    }
    assert.equal((await tempAdmin.get("/api/admin/dashboard")).status, 200);
  });

  it("ED-08 akun yang dihapus: token lamanya langsung tidak berlaku (401)", async () => {
    const temp = await makeMember("sementara");
    assert.equal((await temp.get("/api/auth/me")).status, 200);
    await pool.query("DELETE FROM users WHERE email LIKE 'sementara.%'");
    assert.equal((await temp.get("/api/auth/me")).status, 401);
  });

  it("ED-09 nama berisi HTML disimpan sebagai teks biasa (tidak dieksekusi)", async () => {
    const email = `xss.${Date.now()}@example.com`;
    const name = "<script>alert(1)</script>";
    assert.equal((await newClient().post("/api/auth/register", { email, name, password: "Rahasia123" })).status, 201);
    const me = await (await loginAs(email, "Rahasia123")).get("/api/auth/me");
    assert.equal(me.data.user.name, name); // dikembalikan apa adanya sebagai JSON; React meng-escape saat ditampilkan
  });

  it("ED-10 resync dua kali menghasilkan data identik (idempoten) dan saldo kontrak tetap 0", async () => {
    await admin.post("/api/admin/resync");
    const snapshot = async () => JSON.stringify((await pool.query("SELECT tx_hash, type, token_id, price_wei FROM transactions ORDER BY tx_hash")).rows);
    const first = await snapshot();
    await admin.post("/api/admin/resync");
    assert.equal(await snapshot(), first);
    assert.equal(await balanceOf(ctx.contractInfo.address), 0n);
  });

  it("ED-11 deploy ulang kontrak: backend memakai kontrak baru TANPA restart", async () => {
    const before = (await (await fetch(`${ctx.baseUrl}/api/contract`)).json()).address;
    execFileSync("npx", ["hardhat", "run", "scripts/deploy.js", "--network", "localhost"], { cwd: blockchainDir, stdio: "pipe" });
    const after = (await (await fetch(`${ctx.baseUrl}/api/contract`)).json()).address;
    assert.notEqual(after, before);
    const plan = await admin.get("/api/plan");
    assert.equal(plan.status, 200);
    assert.equal(plan.data.plan.contractAddress.toLowerCase(), after.toLowerCase());
  });
});
