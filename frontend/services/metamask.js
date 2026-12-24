// Interaksi dengan MetaMask (window.ethereum). Tidak ada logika bisnis di sini.
import { BrowserProvider } from "ethers";

export const isMetaMaskInstalled = () => typeof window !== "undefined" && Boolean(window.ethereum);

/** Meminta izin MetaMask untuk melihat akun. Mengembalikan alamat (huruf kecil) atau null. */
export async function requestAccount() {
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  return accounts[0]?.toLowerCase() ?? null;
}

/** Membaca akun yang sudah diizinkan sebelumnya, TANPA memunculkan pop-up. */
export async function readAuthorizedAccount() {
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  return accounts[0]?.toLowerCase() ?? null;
}

export async function readChainId() {
  return Number(await window.ethereum.request({ method: "eth_chainId" }));
}

/** Pindah (atau tambahkan) jaringan Hardhat lokal di MetaMask. */
export async function switchToLocalNetwork(chainId) {
  const hexId = "0x" + chainId.toString(16);
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
  } catch (error) {
    if (error.code === 4902 || error.code === -32603) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: hexId,
          chainName: "Hardhat Local",
          rpcUrls: ["http://127.0.0.1:8545"],
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        }],
      });
    } else {
      throw error;
    }
  }
}

/** Membuka pemilih akun MetaMask supaya pengguna bisa mengganti akun yang aktif. */
export async function chooseAnotherAccount() {
  await window.ethereum.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
}

/** Signer = objek untuk menandatangani pesan dan mengirim transaksi atas nama akun MetaMask aktif. */
export async function getSigner() {
  return new BrowserProvider(window.ethereum).getSigner();
}
