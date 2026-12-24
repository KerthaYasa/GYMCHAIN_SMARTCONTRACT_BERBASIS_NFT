// Halaman awal (publik): hero, cara kerja, dan aturan penting.
import { ArrowRightLeft, CalendarCheck, Coins, Lock, ShieldCheck, ShoppingBag, UserPlus, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect } from "react";
import Footer from "../components/Footer";
import MembershipCard from "../components/MembershipCard";
import Navbar from "../components/Navbar";
import { useAuth } from "../state/AuthState";

// Data contoh untuk kartu di hero (bukan data asli)
const SAMPLE_MEMBERSHIP = { tokenId: "128", isActive: true, isListed: false, expiresAt: "2027-12-31T00:00:00.000Z", remainingDays: 365 };

const STEPS = [
  { icon: UserPlus, title: "Daftar dan hubungkan wallet", text: "Buat akun, lalu buktikan kepemilikan wallet MetaMask dengan tanda tangan digital. Gratis, tanpa gas." },
  { icon: ShoppingBag, title: "Beli membership", text: "Satu pembelian mencetak satu NFT dengan masa aktif 365 hari ke wallet Anda." },
  { icon: ArrowRightLeft, title: "Jual kembali kapan saja", text: "Punya sisa masa aktif 30 hari atau lebih? Pasang listing di marketplace resmi." },
  { icon: Coins, title: "Hasil dibagi otomatis", text: "Smart contract membagi pembayaran: 70% untuk penjual, 30% untuk gym, dalam satu transaksi." },
];

const RULES = [
  { icon: Wallet, title: "Satu wallet, satu membership aktif", text: "Sistem menolak pembelian kedua selama membership masih berlaku." },
  { icon: CalendarCheck, title: "Tanggal kedaluwarsa tetap", text: "Saat dijual kembali, pembeli menerima NFT yang sama dengan tanggal kedaluwarsa yang sama." },
  { icon: Lock, title: "Transfer hanya lewat marketplace", text: "NFT tidak bisa dikirim bebas, sehingga aturan resale dan pembagian hasil tidak bisa dilewati." },
  { icon: ShieldCheck, title: "Aturan dijaga smart contract", text: "Masa aktif, harga, dan pembagian uang ditentukan kontrak di blockchain, bukan database." },
];

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && user) router.replace(user.role === "admin" ? "/admin" : "/dashboard");
  }, [loading, user, router]);

  return (
    <div className="min-h-screen bg-paper">
      <Navbar />

      <section className="bg-hero">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-24 pt-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
          <div className="text-white">
            <p className="chip bg-white/15 text-white">Prototipe NFT · ERC-721 · Hardhat Local</p>
            <h1 className="mt-5 text-5xl font-extrabold leading-[1.04] tracking-tight md:text-6xl">
              Membership gym yang bisa Anda <span className="text-sun">miliki, jual, dan buktikan.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/80">
              Setiap keanggotaan adalah satu NFT. Masa aktifnya tercatat di blockchain, dan jika dijual kembali, pembagian 70% untuk Anda dan 30% untuk gym dijalankan otomatis oleh smart contract.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="btn-accent !px-8 !py-3.5 text-base">Buat akun</Link>
              <Link href="/login" className="btn-light !px-8 !py-3.5 text-base">Login</Link>
            </div>
          </div>
          <div className="w-full max-w-md justify-self-center lg:justify-self-end">
            <div className="rotate-2 transition hover:rotate-0">
              <MembershipCard membership={SAMPLE_MEMBERSHIP} />
            </div>
            <p className="mt-4 text-center text-xs text-white/60">Contoh tampilan kartu</p>
          </div>
        </div>
      </section>

      <section id="cara-kerja" className="mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <div key={title} className="card relative">
              <span className="absolute right-5 top-4 text-4xl font-extrabold text-mist">{index + 1}</span>
              <span className="grid size-12 place-items-center rounded-2xl bg-mist text-brand"><Icon size={22} aria-hidden="true" /></span>
              <h2 className="mt-4 text-lg font-bold text-navy">{title}</h2>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="aturan" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="chip bg-aqua-soft text-aqua">Aturan penting</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-4xl">Transparan dan dijaga oleh kode, bukan janji.</h2>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {RULES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-aqua-soft text-aqua"><Icon size={22} aria-hidden="true" /></span>
              <div>
                <h3 className="font-bold text-navy">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="bg-hero flex flex-wrap items-center justify-between gap-6 rounded-[2rem] px-8 py-10 text-white sm:px-12">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight">Siap mencoba?</h2>
            <p className="mt-1 text-white/75">Buat akun dan beli membership pertama Anda dalam beberapa menit.</p>
          </div>
          <Link href="/register" className="btn-accent !px-8 !py-3.5 text-base">Mulai sekarang</Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
