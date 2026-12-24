// Kartu SALDO ETH sebuah wallet, dibaca LANGSUNG dari blockchain (bukan dari MetaMask) dan diperbarui otomatis.
// Menampilkan juga perubahan saldo terbaru: hijau = bertambah (menerima ETH), merah = berkurang (membayar + gas).
import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";
import { useWalletBalance } from "../hooks/useWalletBalance";
import { formatEth, formatEthReadable, shortAddress } from "../services/formatters";

const formatClock = (date) => date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function BalanceCard({ address, title = "Saldo ETH", note }) {
  const { balanceWei, failed, changes } = useWalletBalance(address);

  return (
    <section className="card" aria-label={title}>
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-aqua-soft text-aqua"><Wallet size={20} aria-hidden="true" /></span>
        <div>
          <h2 className="font-bold text-navy">{title}</h2>
          <p className="font-mono text-xs text-muted">{address ? shortAddress(address) : "wallet belum dipilih"}</p>
        </div>
      </div>

      {failed ? (
        <p className="mt-5 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          Saldo tidak bisa dibaca. Pastikan node blockchain (<code>npm run node</code>) sedang berjalan.
        </p>
      ) : (
        <p className="mt-5 text-4xl font-extrabold tracking-tight text-navy" data-testid="balance-value">
          {balanceWei === null ? "…" : formatEthReadable(balanceWei, 4)} <span className="text-xl text-muted">ETH</span>
        </p>
      )}

      <div className="mt-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Perubahan saldo terbaru</p>
        {changes.length === 0 ? (
          <p className="text-sm text-muted">Belum ada perubahan sejak halaman ini dibuka. Setelah transaksi, perubahan muncul di sini.</p>
        ) : (
          <ul className="space-y-2">
            {changes.map((change) => {
              const gained = change.deltaWei > 0n;
              const Arrow = gained ? ArrowUpRight : ArrowDownRight;
              const amount = gained ? change.deltaWei : -change.deltaWei;
              return (
                <li key={change.at.getTime()} className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold ${gained ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
                  <span className="inline-flex items-center gap-1.5"><Arrow size={16} aria-hidden="true" />{gained ? "+" : "-"}{formatEth(amount, 6)} ETH</span>
                  <span className="text-xs font-medium opacity-80">{formatClock(change.at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {note && <p className="mt-4 text-xs text-muted">{note}</p>}
    </section>
  );
}
