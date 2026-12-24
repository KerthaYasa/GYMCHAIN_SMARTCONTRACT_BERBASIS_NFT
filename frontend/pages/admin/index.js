// Admin Dashboard: ringkasan, monitoring transaksi, dan ringkasan royalti.
import { Activity, BadgeCheck, Banknote, Coins, Store, Tag, Users, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import BalanceCard from "../../components/BalanceCard";
import Notice from "../../components/Notice";
import PageLayout from "../../components/PageLayout";
import StatCard from "../../components/StatCard";
import TransactionTable from "../../components/TransactionTable";
import { backendApi } from "../../services/backendApi";
import { formatEth, formatEthReadable, shortAddress } from "../../services/formatters";
import { useRequireLogin } from "../../state/AuthState";

export default function AdminDashboard() {
  const { ready } = useRequireLogin("admin");
  const [data, setData] = useState(null);
  const [message, setMessage] = useState(null);

  const loadData = useCallback(() => backendApi.getAdminDashboard().then(setData).catch((e) => setMessage({ type: "error", text: e.message })), []);
  useEffect(() => { if (ready) loadData(); }, [ready, loadData]);

  const rebuildDatabase = async () => {
    setMessage({ type: "info", text: "Membangun ulang indeks dari blockchain…" });
    try {
      const result = await backendApi.rebuildDatabaseFromBlockchain();
      setMessage({ type: "success", text: `Sinkronisasi selesai: ${result.eventsReplayed} event diproses ulang dari blockchain.` });
      await loadData();
    } catch (e) {
      setMessage({ type: "error", text: e.message });
    }
  };

  if (!ready) return <PageLayout />;
  const s = data?.summary;

  return (
    <PageLayout
      title="Admin Dashboard"
      subtitle="Ringkasan membership, transaksi, dan pendapatan gym."
      actions={<button className="btn-light" onClick={rebuildDatabase}>Sinkronkan ulang dari blockchain</button>}
    >
      {message && <div className="mb-4"><Notice type={message.type}>{message.text}</Notice></div>}
      {s && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Users} label="Member terdaftar" value={s.totalMembers} />
            <StatCard icon={BadgeCheck} tone="ok" label="Membership aktif" value={`${s.activeMemberships} / ${s.totalMemberships}`} hint="aktif / total NFT dicetak" />
            <StatCard icon={Store} tone="aqua" label="Listing aktif" value={s.activeListings} />
            <StatCard icon={Activity} tone="warn" label="Total transaksi" value={s.transactionCount} hint={`${s.resaleCount} resale`} />
            <StatCard icon={Banknote} label="Pendapatan penjualan awal" value={`${formatEth(s.primaryRevenueWei)} ETH`} hint="beli baru + perpanjangan" />
            <StatCard icon={Coins} tone="ok" label="Total royalti (30% resale)" value={`${formatEth(s.totalRoyaltyWei)} ETH`} />
            <StatCard icon={Wallet} tone="aqua" label="Saldo wallet gym" value={`${formatEthReadable(s.gymWalletBalanceWei, 4)} ETH`} hint={shortAddress(data.plan.gymWallet)} />
            <StatCard icon={Tag} tone="warn" label="Harga membership saat ini" value={`${formatEth(data.plan.priceWei)} ETH`} hint="dibaca dari smart contract" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <section className="card min-w-0">
              <h2 className="mb-4 text-lg font-bold text-navy">Monitoring transaksi (20 terakhir)</h2>
              <TransactionTable transactions={data.recentTransactions} />
            </section>
            <BalanceCard
              address={data.plan.gymWallet}
              title="Saldo wallet gym (langsung)"
              note="Dibaca langsung dari blockchain dan diperbarui otomatis. Setelah resale, kenaikan 30% muncul di sini."
            />
          </div>
        </>
      )}
    </PageLayout>
  );
}
