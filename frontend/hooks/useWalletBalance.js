// Membaca saldo ETH sebuah wallet langsung dari blockchain, diperbarui otomatis tiap beberapa detik.
// Juga mencatat PERUBAHAN saldo (bertambah / berkurang) selama halaman dibuka, supaya terlihat jelas
// saat uang masuk atau keluar (misalnya penjual +1.4 ETH, gym +0.6 ETH, pembeli -2 ETH - gas).
import { useEffect, useRef, useState } from "react";
import { readBalanceWei } from "../services/blockchainReader";

export function useWalletBalance(address, intervalMs = 3000) {
  const [balanceWei, setBalanceWei] = useState(null);
  const [failed, setFailed] = useState(false);
  const [changes, setChanges] = useState([]); // perubahan terbaru di atas: { deltaWei, balanceWei, at }
  const previousBalance = useRef(null);

  useEffect(() => {
    previousBalance.current = null;
    setBalanceWei(null);
    setChanges([]);
    if (!address) return undefined;

    let stopped = false;
    async function refresh() {
      try {
        const current = await readBalanceWei(address);
        if (stopped) return;
        setFailed(false);
        if (previousBalance.current !== null && current !== previousBalance.current) {
          const change = { deltaWei: current - previousBalance.current, balanceWei: current, at: new Date() };
          setChanges((list) => [change, ...list].slice(0, 5));
        }
        previousBalance.current = current;
        setBalanceWei(current);
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, intervalMs);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [address, intervalMs]);

  return { balanceWei, failed, changes };
}
