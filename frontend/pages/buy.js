// Beli membership baru (BR-05) atau perpanjang (BR-06).
import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import MembershipCard, { MembershipCardPlaceholder } from "../components/MembershipCard";
import { TransactionNotice } from "../components/Notice";
import PageLayout from "../components/PageLayout";
import WalletStatusBar from "../components/WalletStatusBar";
import { useBlockchainTransaction } from "../hooks/useBlockchainTransaction";
import { backendApi } from "../services/backendApi";
import { formatEth } from "../services/formatters";
import { buyMembership, renewMembership } from "../services/smartContract";
import { useRequireLogin } from "../state/AuthState";
import { useWallet } from "../state/WalletState";

export default function Buy() {
  const { user, ready } = useRequireLogin();
  const wallet = useWallet();
  const [plan, setPlan] = useState(null);
  const [membership, setMembership] = useState(null);

  const loadData = useCallback(async () => {
    const [planData, membershipData] = await Promise.all([backendApi.getPlan(), backendApi.getMyMembership()]);
    setPlan(planData.plan);
    setMembership(membershipData);
  }, []);
  useEffect(() => { if (ready) loadData().catch(() => {}); }, [ready, user?.walletAddress, loadData]);
  const transaction = useBlockchainTransaction(loadData);

  if (!ready || !plan || !membership) return <PageLayout />;

  const m = membership;
  const price = BigInt(plan.priceWei);
  const hasActive = m.hasMembership && m.isActive;
  const canBuyNew = wallet.ready && !hasActive && !transaction.busy;
  const canRenew = wallet.ready && m.hasMembership && !m.isListed && !transaction.busy;
  const benefits = [
    `Masa aktif ${plan.durationDays} hari`,
    "NFT dicetak otomatis ke wallet Anda",
    `Bisa dijual kembali (sisa minimal ${plan.minResaleDays} hari)`,
    "Seluruh pembayaran langsung diterima gym",
  ];

  return (
    <PageLayout title="Buy Membership" subtitle="Beli membership baru atau perpanjang masa aktif NFT Anda.">
      <WalletStatusBar />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <section className="card space-y-5">
          <div>
            <p className="chip bg-aqua-soft text-aqua">{plan.name}</p>
            <p className="mt-3 text-5xl font-extrabold tracking-tight text-navy">{formatEth(plan.priceWei)} <span className="text-2xl text-muted">ETH</span></p>
          </div>
          <ul className="space-y-2.5">
            {benefits.map((text) => (
              <li key={text} className="flex items-center gap-3 text-sm text-ink">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ok-soft text-ok"><Check size={13} strokeWidth={3} aria-hidden="true" /></span>
                {text}
              </li>
            ))}
          </ul>
          <TransactionNotice transaction={transaction} />
          <div className="flex flex-wrap gap-3">
            <button className="btn-primary" disabled={!canBuyNew} onClick={() => transaction.run("Pembelian membership", () => buyMembership(price))}>
              Beli membership baru
            </button>
            <button className="btn-outline" disabled={!canRenew} onClick={() => transaction.run("Perpanjangan", () => renewMembership(price))}>
              Perpanjang +{plan.durationDays} hari
            </button>
          </div>
          {hasActive && <p className="text-sm text-muted">Anda masih punya membership aktif, jadi pembelian baru dinonaktifkan (satu wallet satu membership aktif). Anda dapat memperpanjang.</p>}
          {m.isListed && <p className="text-sm text-warn">NFT Anda sedang dijual. Batalkan listing di Marketplace sebelum memperpanjang.</p>}
          {m.hasMembership && !m.isActive && <p className="text-sm text-muted">Membership Anda kedaluwarsa. Perpanjang NFT yang sama, atau beli membership baru (NFT lama tersimpan sebagai arsip).</p>}
        </section>
        <section>{m.hasMembership ? <MembershipCard membership={m} /> : <MembershipCardPlaceholder />}</section>
      </div>
    </PageLayout>
  );
}
