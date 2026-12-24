// Tabel riwayat transaksi (dipakai di My Membership, Dashboard, dan Admin).
import { ArrowRight, ReceiptText } from "lucide-react";
import { formatDateTime, formatEth, shortAddress, TRANSACTION_LABELS } from "../services/formatters";

const TYPE_STYLE = {
  BUY: "bg-mist text-brand",
  RENEW: "bg-mist text-brand",
  LIST: "bg-aqua-soft text-aqua",
  CANCEL: "bg-warn-soft text-warn",
  RESALE: "bg-ok-soft text-ok",
  PRICE_UPDATE: "bg-warn-soft text-warn",
};

export default function TransactionTable({ transactions, showShares = true }) {
  if (!transactions?.length) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-muted">
        <ReceiptText size={32} aria-hidden="true" />
        <p>Belum ada transaksi.</p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[680px]">
        <thead className="bg-mist">
          <tr>
            <th className="th">Waktu</th>
            <th className="th">Jenis</th>
            <th className="th">NFT</th>
            <th className="th">Dari → Ke</th>
            <th className="th">Harga (ETH)</th>
            {showShares && <th className="th">Penjual / Gym (ETH)</th>}
            <th className="th">Tx</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {transactions.map((t) => (
            <tr key={t.txHash} className="hover:bg-paper">
              <td className="td whitespace-nowrap text-muted">{formatDateTime(t.createdAt)}</td>
              <td className="td"><span className={`chip ${TYPE_STYLE[t.type] ?? "bg-mist text-navy"}`}>{TRANSACTION_LABELS[t.type] ?? t.type}</span></td>
              <td className="td font-semibold">{t.tokenId ? `#${t.tokenId}` : "-"}</td>
              <td className="td font-mono text-xs text-muted">
                {shortAddress(t.from)}
                {t.to && (<><ArrowRight size={12} className="mx-1 inline" aria-hidden="true" />{shortAddress(t.to)}</>)}
              </td>
              <td className="td font-semibold">{t.priceWei !== "0" ? formatEth(t.priceWei) : "-"}</td>
              {showShares && (
                <td className="td">{t.type === "RESALE" ? `${formatEth(t.sellerShareWei)} / ${formatEth(t.gymShareWei)}` : "-"}</td>
              )}
              <td className="td font-mono text-xs text-muted" title={t.txHash}>{t.txHash.slice(0, 10)}…</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
