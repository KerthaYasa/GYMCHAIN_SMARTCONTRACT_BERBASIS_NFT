// Membaca SALDO ETH langsung dari node blockchain, TANPA lewat MetaMask.
//
// Mengapa ada file ini? Tampilan saldo di MetaMask sering membingungkan (misalnya menampilkan 0.00 padahal
// jaringan atau akun yang dipilih berbeda). Dengan membaca langsung dari node, saldo di website selalu
// sama dengan kenyataan di blockchain, sehingga perubahan saldo saat transaksi dan resale pasti terlihat.
const NODE_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545";

/** Mengembalikan saldo (dalam wei, tipe BigInt). Melempar error jika node tidak bisa dihubungi. */
export async function readBalanceWei(address) {
  const response = await fetch(NODE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [address, "latest"] }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return BigInt(data.result);
}

