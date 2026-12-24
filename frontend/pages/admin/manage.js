// Manage Membership: ubah harga paket (BR-12, transaksi ke kontrak) dan verifikasi status akses.
import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import Notice, { TransactionNotice } from "../../components/Notice";
import PageLayout from "../../components/PageLayout";
import { useBlockchainTransaction } from "../../hooks/useBlockchainTransaction";
import { backendApi } from "../../services/backendApi";
import { formatDate, formatEth, parseEthInput, shortAddress } from "../../services/formatters";
import { setMembershipPrice } from "../../services/smartContract";
import { useRequireLogin } from "../../state/AuthState";
import { useWallet } from "../../state/WalletState";

export default function ManageMembership() {
  const { ready } = useRequireLogin("admin");
  const wallet = useWallet();
  const [plan, setPlan] = useState(null);
  const [newPrice, setNewPrice] = useState("");
  const [query, setQuery] = useState("");
  const [access, setAccess] = useState(null);
  const [accessError, setAccessError] = useState("");

  const loadPlan = useCallback(async () => setPlan((await backendApi.getPlan()).plan), []);
  useEffect(() => { if (ready) loadPlan().catch(() => {}); }, [ready, loadPlan]);
  const transaction = useBlockchainTransaction(loadPlan);

  const verifyAccess = async (e) => {
    e.preventDefault();
    setAccess(null);
    setAccessError("");
    try {
      setAccess(await backendApi.verifyAccess(query));
    } catch (err) {
      setAccessError(err.message);
    }
  };

  if (!ready || !plan) return <PageLayout />;

  const priceWei = parseEthInput(newPrice);
  const isGymWallet = wallet.account === plan.gymWallet;
  const canSetPrice = wallet.account && wallet.chainId === wallet.expectedChainId && isGymWallet && priceWei && !transaction.busy;

  return (
    <PageLayout title="Manage Membership" subtitle="Atur harga membership dan periksa status akses anggota.">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4">
          <h2 className="text-lg font-bold text-navy">Harga membership baru</h2>
          <p className="text-5xl font-extrabold tracking-tight text-navy">{formatEth(plan.priceWei)} <span className="text-2xl text-muted">ETH</span></p>
          <p className="text-sm text-muted">Harga tersimpan di smart contract. Perubahan memerlukan tanda tangan wallet gym ({shortAddress(plan.gymWallet)}). Membership yang sudah dibeli tidak terpengaruh.</p>
          {!wallet.account ? (
            <button className="btn-primary" onClick={wallet.connect} disabled={wallet.busy}>Connect MetaMask</button>
          ) : wallet.chainId !== wallet.expectedChainId ? (
            <button className="btn-primary" onClick={wallet.switchNetwork}>Pindah jaringan</button>
          ) : !isGymWallet ? (
            <Notice type="warning">Akun MetaMask aktif ({shortAddress(wallet.account)}) bukan wallet gym. Ganti ke {shortAddress(plan.gymWallet)}.</Notice>
          ) : null}
          <div>
            <label className="label" htmlFor="new-price">Harga baru (ETH)</label>
            <input id="new-price" className="field max-w-xs" inputMode="decimal" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="contoh: 0.5" />
          </div>
          <TransactionNotice transaction={transaction} />
          <button className="btn-primary" disabled={!canSetPrice} onClick={() => transaction.run("Perubahan harga", () => setMembershipPrice(priceWei)).then(() => setNewPrice(""))}>Ubah harga</button>
        </section>

        <section className="card space-y-4">
          <h2 className="text-lg font-bold text-navy">Verifikasi akses membership</h2>
          <form onSubmit={verifyAccess} className="space-y-3">
            <label className="label" htmlFor="access-query">Alamat wallet (0x…) atau token ID</label>
            <input id="access-query" className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="0x… atau 1" required />
            <button className="btn-outline"><Search size={16} aria-hidden="true" />Periksa</button>
          </form>
          <Notice type="error">{accessError}</Notice>
          {access && (
            <div data-testid="access-result" className={`rounded-2xl border p-5 text-sm ${access.hasAccess ? "border-ok/40 bg-ok-soft" : "border-bad/40 bg-bad-soft"}`}>
              <p className={`text-lg font-extrabold ${access.hasAccess ? "text-ok" : "text-bad"}`}>{access.hasAccess ? "AKSES DITERIMA" : "AKSES DITOLAK"}</p>
              <p className="mt-1">{access.reason}</p>
              {access.found && (
                <ul className="mt-3 space-y-1 text-muted">
                  <li>Token: #{access.tokenId}</li>
                  <li>Pemilik: <span className="break-all font-mono text-xs">{access.owner}</span></li>
                  <li>Berlaku sampai: {formatDate(access.expiresAt)} ({access.isActive ? `${access.remainingDays} hari lagi` : "kedaluwarsa"})</li>
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </PageLayout>
  );
}
