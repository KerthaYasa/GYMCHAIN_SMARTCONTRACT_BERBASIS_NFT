// Menyimpan status koneksi MetaMask: akun aktif, jaringan, dan apakah cocok dengan wallet terdaftar.
import { createContext, useContext, useEffect, useState } from "react";
import { backendApi } from "../services/backendApi";
import { getContractInfo, toFriendlyErrorMessage } from "../services/smartContract";
import {
  chooseAnotherAccount, getSigner, isMetaMaskInstalled, readAuthorizedAccount, readChainId, requestAccount, switchToLocalNetwork,
} from "../services/metamask";
import { useAuth } from "./AuthState";

const WalletContext = createContext(null);
const REMEMBER_KEY = "gymchain_wallet_connected"; // menandai bahwa pengguna memilih tetap terhubung

export function WalletProvider({ children }) {
  const { user, refresh } = useAuth();
  const [account, setAccount] = useState(null); // akun MetaMask aktif (huruf kecil)
  const [chainId, setChainId] = useState(null);
  const [expectedChainId, setExpectedChainId] = useState(31337);
  const [metaMaskPresent, setMetaMaskPresent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Saat halaman dibuka: pulihkan koneksi (tanpa pop-up) dan pantau perubahan akun/jaringan di MetaMask
  useEffect(() => {
    if (!isMetaMaskInstalled()) return;
    setMetaMaskPresent(true);
    readChainId().then(setChainId).catch(() => {});
    if (localStorage.getItem(REMEMBER_KEY) === "1") {
      readAuthorizedAccount().then(setAccount).catch(() => {});
    }
    const onAccountsChanged = (accounts) => {
      const next = accounts[0]?.toLowerCase() ?? null;
      if (localStorage.getItem(REMEMBER_KEY) === "1" || next === null) setAccount(next);
    };
    const onChainChanged = (hexId) => setChainId(Number(hexId));
    window.ethereum.on?.("accountsChanged", onAccountsChanged);
    window.ethereum.on?.("chainChanged", onChainChanged);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAccountsChanged);
      window.ethereum.removeListener?.("chainChanged", onChainChanged);
    };
  }, []);

  // Chain ID yang diharapkan berasal dari kontrak yang di-deploy
  useEffect(() => {
    if (!user) return;
    getContractInfo().then((info) => setExpectedChainId(info.chainId)).catch(() => {});
  }, [user]);

  const guarded = async (work) => {
    setBusy(true);
    setError("");
    try {
      return await work();
    } catch (e) {
      setError(toFriendlyErrorMessage(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    guarded(async () => {
      const next = await requestAccount();
      localStorage.setItem(REMEMBER_KEY, "1");
      setAccount(next);
      setChainId(await readChainId());
    });

  // MetaMask tidak punya "putuskan koneksi" lewat kode; kita hanya melupakan koneksi di aplikasi ini.
  const disconnect = () => {
    localStorage.removeItem(REMEMBER_KEY);
    setAccount(null);
    setError("");
  };

  const switchNetwork = () =>
    guarded(async () => {
      await switchToLocalNetwork(expectedChainId);
      setChainId(await readChainId());
    });

  const pickAnotherAccount = () =>
    guarded(async () => {
      await chooseAnotherAccount();
      setAccount(await readAuthorizedAccount());
    });

  // BR-02/BR-03: minta nonce -> tanda tangan di MetaMask -> backend memverifikasi -> wallet terhubung ke akun
  const linkWallet = () =>
    guarded(async () => {
      const { message } = await backendApi.requestWalletNonce(account);
      const signer = await getSigner();
      const signature = await signer.signMessage(message);
      await backendApi.verifyWalletSignature(account, signature);
      await refresh();
    });

  /**
   * Status wallet untuk halaman member:
   *  no-metamask | not-connected | wrong-network | not-linked | mismatch | ready
   */
  const linked = user?.walletAddress ?? null;
  let status = "ready";
  if (!metaMaskPresent) status = "no-metamask";
  else if (!account) status = "not-connected";
  else if (chainId !== expectedChainId) status = "wrong-network";
  else if (!linked) status = "not-linked";
  else if (account !== linked) status = "mismatch";

  const value = {
    account, chainId, expectedChainId, status, ready: status === "ready", linked, busy, error,
    connect, disconnect, switchNetwork, pickAnotherAccount, linkWallet,
  };
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export const useWallet = () => useContext(WalletContext);
