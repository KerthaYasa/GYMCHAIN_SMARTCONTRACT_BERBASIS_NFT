// Dashboard member: ringkasan membership, saldo wallet, dan transaksi terakhir.
import { BadgeCheck, CalendarClock, Store, Ticket, Wallet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import MembershipCard, { MembershipCardPlaceholder } from "../components/MembershipCard";
import PageLayout from "../components/PageLayout";
import StatCard from "../components/StatCard";
import TransactionTable from "../components/TransactionTable";
import WalletStatusBar from "../components/WalletStatusBar";
import { useWalletBalance } from "../hooks/useWalletBalance";
import { backendApi } from "../services/backendApi";
import { formatEthReadable, shortAddress } from "../services/formatters";
import { useRequireLogin } from "../state/AuthState";

export default function Dashboard() {
  const { user, ready } = useRequireLogin();
  const [membership, setMembership] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const { balanceWei } = useWalletBalance(user?.walletAddress);

  const loadData = useCallback(async () => {
    const [membershipData, transactionData] = await Promise.all([backendApi.getMyMembership(), backendApi.getMyTransactions()]);
    setMembership(membershipData);
    setTransactions(transactionData.transactions.slice(0, 5));
  }, []);
  useEffect(() => { if (ready) loadData().catch(() => {}); }, [ready, user?.walletAddress, loadData]);

  if (!ready) return <PageLayout />;

  const hasMembership = membership?.hasMembership;
  const statusText = !hasMembership ? "Belum punya" : membership.isActive ? "Aktif" : "Kedaluwarsa";
  const statusTone = !hasMembership ? "warn" : membership.isActive ? "ok" : "bad";

  return (
    <PageLayout
      title={`Halo, ${user.name}`}
      subtitle={`Wallet terdaftar: ${user.walletAddress ? shortAddress(user.walletAddress) : "belum ada"}`}
    >
      <WalletStatusBar />
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={BadgeCheck} tone={statusTone} label="Status membership" value={statusText} hint={hasMembership ? `NFT #${membership.tokenId}` : "Beli untuk memulai"} />
        <StatCard icon={CalendarClock} tone="brand" label="Sisa masa aktif" value={hasMembership && membership.isActive ? `${membership.remainingDays} hari` : "-"} hint={hasMembership ? `sampai ${new Date(membership.expiresAt).toLocaleDateString("id-ID")}` : undefined} />
        <StatCard icon={Wallet} tone="aqua" label="Saldo wallet" value={balanceWei === null ? "-" : `${formatEthReadable(balanceWei, 4)} ETH`} hint="dibaca langsung dari blockchain" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-lg font-bold text-navy">Kartu membership</h2>
          {hasMembership ? <MembershipCard membership={membership} /> : <MembershipCardPlaceholder />}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/buy" className="btn-primary"><Ticket size={16} aria-hidden="true" />{hasMembership ? "Kelola membership" : "Beli membership"}</Link>
            <Link href="/marketplace" className="btn-outline"><Store size={16} aria-hidden="true" />Marketplace</Link>
          </div>
        </section>
        <section className="card min-w-0">
          <h2 className="mb-4 text-lg font-bold text-navy">Transaksi terakhir</h2>
          <TransactionTable transactions={transactions} showShares={false} />
        </section>
      </div>
    </PageLayout>
  );
}
