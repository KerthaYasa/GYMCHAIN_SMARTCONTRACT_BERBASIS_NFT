// Kotak pesan: info / sukses / peringatan / error.
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

const STYLES = {
  info: { box: "border-brand/25 bg-mist text-navy", icon: Info },
  success: { box: "border-ok/30 bg-ok-soft text-ok", icon: CheckCircle2 },
  warning: { box: "border-warn/30 bg-warn-soft text-warn", icon: AlertTriangle },
  error: { box: "border-bad/30 bg-bad-soft text-bad", icon: XCircle },
};

export default function Notice({ type = "info", children }) {
  if (!children) return null;
  const { box, icon: Icon } = STYLES[type];
  return (
    <div role={type === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-soft ${box}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Menampilkan hasil useBlockchainTransaction (menunggu / berhasil / peringatan / gagal). */
export function TransactionNotice({ transaction }) {
  if (transaction.status === "idle") return null;
  const type = { pending: "info", success: "success", warning: "warning", error: "error" }[transaction.status];
  return (
    <Notice type={type}>
      {transaction.message}
      {transaction.hash && <span className="mt-1 block break-all font-mono text-xs opacity-80">tx: {transaction.hash}</span>}
    </Notice>
  );
}
