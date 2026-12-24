// Hook untuk menjalankan satu aksi transaksi dari awal sampai akhir:
//   1. kirim transaksi ke kontrak (MetaMask)  2. minta backend mencatat ke database  3. segarkan tampilan
//
// Dipakai di halaman seperti ini:
//   const transaction = useBlockchainTransaction(muatUlangData);
//   transaction.run("Pembelian membership", () => buyMembership(harga));
import { useCallback, useState } from "react";
import { backendApi } from "../services/backendApi";
import { toFriendlyErrorMessage } from "../services/smartContract";

export function useBlockchainTransaction(onFinished) {
  const [state, setState] = useState({ status: "idle", message: "", hash: null });

  const run = useCallback(
    async (label, sendTransaction) => {
      setState({ status: "pending", message: `${label}: konfirmasikan di MetaMask…`, hash: null });
      let hash;
      try {
        hash = await sendTransaction();
      } catch (error) {
        setState({ status: "error", message: toFriendlyErrorMessage(error), hash: null });
        return false;
      }
      setState({ status: "pending", message: "Transaksi masuk ke blockchain, mencatat ke database…", hash });
      try {
        await backendApi.recordTransaction(hash);
        setState({ status: "success", message: `${label} berhasil.`, hash });
      } catch (error) {
        // Transaksi di blockchain SUDAH berhasil; hanya pencatatan database yang gagal.
        setState({
          status: "warning",
          message: `Transaksi berhasil di blockchain, tetapi belum tercatat di database (${error.message}). Muat ulang halaman; data utama tetap aman di blockchain.`,
          hash,
        });
      }
      await onFinished?.();
      return true;
    },
    [onFinished]
  );

  const reset = useCallback(() => setState({ status: "idle", message: "", hash: null }), []);
  return { ...state, run, reset, busy: state.status === "pending" };
}
