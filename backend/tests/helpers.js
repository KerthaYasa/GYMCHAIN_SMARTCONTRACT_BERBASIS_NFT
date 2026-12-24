// Fungsi bantu bersama untuk semua file test backend (klien HTTP berisi cookie, login, wallet, waktu blockchain).
import assert from "node:assert/strict";
import { ethers } from "ethers";
import { createApp } from "../src/app.js";
import { getChain } from "../src/config/blockchain.js";
import { pool } from "../src/config/database.js";

export const DAY = 86400;
export const ETH = (value) => ethers.parseEther(String(value));

// Diisi oleh startTestServer()
export const ctx = { baseUrl: "", server: null, provider: null, contractInfo: null, signers: [] };

/** Menjalankan server API di port acak dan menyiapkan akses ke blockchain. */
export async function startTestServer() {
  const chain = getChain();
  ctx.provider = chain.provider;
  ctx.contractInfo = chain.info;
  ctx.signers = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ctx.provider.getSigner(i)));
  ctx.server = createApp().listen(0);
  ctx.baseUrl = `http://127.0.0.1:${ctx.server.address().port}`;
  return ctx;
}

export async function stopTestServer() {
  ctx.server?.close();
  await pool.end();
}

/** Klien HTTP kecil yang menyimpan cookie (seperti browser). */
function makeClient() {
  let cookie = "";
  return {
    async request(method, path, body, extraHeaders = {}) {
      const response = await fetch(ctx.baseUrl + path, {
        method,
        headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...extraHeaders },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      for (const setCookie of response.headers.getSetCookie()) {
        const [pair] = setCookie.split(";");
        const [, value] = pair.split("=");
        cookie = value === "" ? "" : pair;
      }
      let data = null;
      try { data = await response.json(); } catch { /* respons tanpa body */ }
      return { status: response.status, data, headers: response.headers };
    },
    setRawCookie(value) { cookie = value; },
    getCookie: () => cookie,
  };
}

export function newClient() {
  const c = makeClient();
  const bound = {
    request: c.request,
    get: (path) => c.request("GET", path),
    post: (path, body) => c.request("POST", path, body ?? {}),
    setRawCookie: c.setRawCookie,
    getCookie: c.getCookie,
  };
  return bound;
}

export async function loginAs(email, password) {
  const client = newClient();
  const res = await client.post("/api/auth/login", { email, password });
  assert.equal(res.status, 200, `login ${email} gagal: ${JSON.stringify(res.data)}`);
  return client;
}

/** Alur "Connect Wallet": minta nonce -> tanda tangan -> verifikasi. */
export async function linkWallet(client, signer) {
  const address = (await signer.getAddress()).toLowerCase();
  const nonce = await client.post("/api/wallet/nonce", { address });
  assert.equal(nonce.status, 200, JSON.stringify(nonce.data));
  const signature = await signer.signMessage(nonce.data.message);
  return client.post("/api/wallet/verify", { address, signature });
}

export const contractAs = (signer) => new ethers.Contract(ctx.contractInfo.address, ctx.contractInfo.abi, signer);
export const sendAndWait = async (txPromise) => (await (await txPromise).wait());
export const sync = (client, receipt) => client.post("/api/transactions/sync", { txHash: receipt.hash });
export const balanceOf = (address) => ctx.provider.getBalance(address);
export async function advanceTime(days) {
  await ctx.provider.send("evm_increaseTime", [Math.round(days * DAY)]);
  await ctx.provider.send("evm_mine", []);
}
export const rowCount = async (table) => Number((await pool.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);

