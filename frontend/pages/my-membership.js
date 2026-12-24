// Detail membership (dibaca langsung dari smart contract) + riwayat transaksi.
import { useEffect, useState } from "react";
import MembershipCard, { MembershipCardPlaceholder } from "../components/MembershipCard";
import PageLayout from "../components/PageLayout";
import TransactionTable from "../components/TransactionTable";
import WalletStatusBar from "../components/WalletStatusBar";
import { backendApi } from "../services/backendApi";
import { formatDate, formatEth, shortAddress } from "../services/formatters";
import { useRequireLogin } from "../state/AuthState";

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm font-semibold text-navy">{children}</dd>
    </div>
  );
}

export default function MyMembership() {
  const { user, ready } = useRequireLogin();
  const [membership, setMembership] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [contract, setContract] = useState(null);

  useEffect(() => {
    if (!ready) return;
    Promise.all([backendApi.getMyMembership(), backendApi.getMyTransactions(), backendApi.getContractInfo()])
      .then(([membershipData, transactionData, contractInfo]) => {
        setMembership(membershipData);
        setTransactions(transactionData.transactions);
        setContract(contractInfo);
      })
      .catch(() => {});
  }, [ready, user?.walletAddress]);

  if (!ready) return <PageLayout />;
  const m = membership;

  return (
    <PageLayout title="My Membership" subtitle="Status, masa aktif, dan riwayat transaksi membership Anda.">
      <WalletStatusBar />
      {m?.hasMembership ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <MembershipCard membership={m} />
          <dl className="card self-start">
            <DetailRow label="Status akses">
              <span className={m.isActive ? "text-ok" : "text-bad"}>{m.isActive ? "Aktif, memberi akses gym" : "Kedaluwarsa, tidak memberi akses"}</span>
            </DetailRow>
            <DetailRow label="Token ID">#{m.tokenId}</DetailRow>
            <DetailRow label="Berlaku sampai">{formatDate(m.expiresAt)}</DetailRow>
            <DetailRow label="Sisa waktu">{m.isActive ? `${m.remainingDays} hari` : "0 hari"}</DetailRow>
            <DetailRow label="Pemilik NFT"><span className="break-all font-mono text-xs">{m.owner}</span></DetailRow>
            <DetailRow label="Listing">{m.isListed ? `Sedang dijual seharga ${formatEth(m.listingPriceWei)} ETH` : "Tidak dijual"}</DetailRow>
            <DetailRow label="NFT arsip">{Math.max(m.ownedCount - 1, 0)} (kedaluwarsa, tersimpan di wallet)</DetailRow>
            <DetailRow label="Kontrak"><span className="font-mono text-xs">{contract ? shortAddress(contract.address) : "-"}</span></DetailRow>
          </dl>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <MembershipCardPlaceholder text="Belum ada membership aktif" />
          <div className="card self-start text-sm text-muted">
            Belum ada membership aktif di wallet ini.{m?.ownedCount > 0 && ` (${m.ownedCount} NFT lama tersimpan di wallet)`}
          </div>
        </div>
      )}
      <section className="card mt-6">
        <h2 className="mb-4 text-lg font-bold text-navy">Riwayat transaksi</h2>
        <TransactionTable transactions={transactions} />
      </section>
    </PageLayout>
  );
}
