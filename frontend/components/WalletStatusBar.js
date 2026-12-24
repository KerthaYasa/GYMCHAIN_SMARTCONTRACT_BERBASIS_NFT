// Menampilkan status wallet dan tombol aksi yang sesuai (tidak tampil jika semuanya sudah siap).
// Dipakai di halaman member. Status dihitung di state/WalletState.js.
import { Link2, PlugZap, ShieldCheck, TriangleAlert, Wallet } from "lucide-react";
import { useWallet } from "../state/WalletState";
import { shortAddress } from "../services/formatters";
import Notice from "./Notice";

export default function WalletStatusBar() {
  const w = useWallet();
  if (w.ready) return null;

  const content = {
    "no-metamask": {
      tone: "bg-bad-soft text-bad",
      icon: TriangleAlert,
      title: "MetaMask tidak terdeteksi",
      text: "MetaMask tidak terdeteksi di browser ini. Pasang ekstensi MetaMask lalu muat ulang halaman.",
    },
    "not-connected": {
      tone: "bg-warn-soft text-warn",
      icon: Wallet,
      title: "Hubungkan wallet",
      text: "Wallet belum terhubung. Hubungkan MetaMask untuk membeli, memperpanjang, atau menjual membership.",
      action: <button className="btn-primary" onClick={w.connect} disabled={w.busy}>Connect MetaMask</button>,
    },
    "wrong-network": {
      tone: "bg-warn-soft text-warn",
      icon: PlugZap,
      title: "Jaringan salah",
      text: `MetaMask berada di jaringan yang salah. Pindah ke jaringan Hardhat lokal (chain ID ${w.expectedChainId}).`,
      action: <button className="btn-primary" onClick={w.switchNetwork} disabled={w.busy}>Pindah jaringan</button>,
    },
    "not-linked": {
      tone: "bg-mist text-brand",
      icon: ShieldCheck,
      title: "Verifikasi kepemilikan wallet",
      text: `Wallet ${shortAddress(w.account)} belum terhubung ke akun Anda. Tanda tangani pesan di MetaMask untuk membuktikan Anda pemiliknya (gratis, tanpa gas).`,
      action: <button className="btn-primary" onClick={w.linkWallet} disabled={w.busy}>Verifikasi wallet</button>,
    },
    mismatch: {
      tone: "bg-bad-soft text-bad",
      icon: Link2,
      title: "Akun MetaMask tidak cocok",
      text: `Akun MetaMask aktif (${shortAddress(w.account)}) berbeda dari wallet terdaftar akun ini (${shortAddress(w.linked)}). Ganti akun MetaMask ke wallet terdaftar. Transaksi dinonaktifkan sampai cocok.`,
      action: <button className="btn-outline" onClick={w.pickAnotherAccount} disabled={w.busy}>Pilih akun lain</button>,
    },
  }[w.status];
  const Icon = content.icon;

  return (
    <div className="mb-6 space-y-3">
      <div className="card flex flex-wrap items-center gap-4 !p-5">
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${content.tone}`}>
          <Icon size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-navy">{content.title}</p>
          <p className="text-sm text-muted">{content.text}</p>
        </div>
        {content.action}
      </div>
      {w.error && <Notice type="error">{w.error}</Notice>}
    </div>
  );
}
