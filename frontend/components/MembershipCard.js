// Tampilan kartu membership NFT. Gambar latar: public/kartu-membership.svg (ganti file itu untuk desain sendiri).
// Teks (nomor NFT, status, tanggal) ditulis oleh website di atas gambar.
import { formatDate } from "../services/formatters";

const CARD_IMAGE = "/kartu-membership.svg";

export default function MembershipCard({ membership }) {
  const { tokenId, isActive, isListed, expiresAt, remainingDays } = membership;
  const status = !isActive
    ? { text: "Kedaluwarsa", cls: "bg-bad text-white" }
    : isListed
      ? { text: "Sedang dijual", cls: "bg-sun text-navy" }
      : { text: "Aktif", cls: "bg-ok text-white" };

  return (
    <div className={`relative aspect-[8/5] w-full max-w-md overflow-hidden rounded-[1.75rem] shadow-lift ${isActive ? "" : "grayscale"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CARD_IMAGE} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 flex flex-col justify-between p-6 text-white">
        <div className="flex items-start justify-between gap-2">
          <p className="text-lg font-extrabold tracking-tight">GYM<span className="text-sun">CHAIN</span></p>
          <div className="flex flex-col items-end gap-1.5">
            <span className="chip bg-white text-navy">NFT #{tokenId}</span>
            <span className={`chip ${status.cls}`}>{status.text}</span>
          </div>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-white/70">Paket</p>
            <p className="font-bold">Membership Tahunan</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-white/70">Berlaku sampai</p>
            <p className="text-xl font-extrabold leading-tight">{formatDate(expiresAt)}</p>
            <p className="text-xs text-white/80">{isActive ? `${remainingDays} hari tersisa` : "tidak memberi akses"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Kartu kosong untuk pengguna yang belum punya membership. */
export function MembershipCardPlaceholder({ text = "Belum ada membership" }) {
  return (
    <div className="relative grid aspect-[8/5] w-full max-w-md place-items-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-line bg-white/60 text-center">
      <div>
        <p className="text-lg font-bold text-navy">{text}</p>
        <p className="mt-1 text-sm text-muted">Kartu NFT Anda akan tampil di sini.</p>
      </div>
    </div>
  );
}
