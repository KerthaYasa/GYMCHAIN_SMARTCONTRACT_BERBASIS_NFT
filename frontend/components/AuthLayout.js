// Kerangka halaman Login dan Daftar: latar gradasi, pesan singkat di kiri, kartu formulir putih di kanan.
import { Check } from "lucide-react";
import Footer from "./Footer";
import Navbar from "./Navbar";

const HIGHLIGHTS = [
  "Membership gym berupa NFT yang benar-benar Anda miliki",
  "Jual kembali dengan aturan jelas, tanggal kedaluwarsa tetap",
  "Pembagian hasil 70% penjual dan 30% gym otomatis",
];

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <section className="bg-hero flex-1">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-16">
          <div className="hidden text-white lg:block">
            <p className="chip bg-white/15 text-white">GYMCHAIN</p>
            <h2 className="mt-4 text-5xl font-extrabold leading-[1.08] tracking-tight">
              Keanggotaan gym yang <span className="text-sun">bisa dipindahtangankan</span> dengan aman.
            </h2>
            <ul className="mt-8 space-y-4">
              {HIGHLIGHTS.map((text) => (
                <li key={text} className="flex items-start gap-3 text-lg text-white/90">
                  <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-full bg-sun text-navy"><Check size={15} strokeWidth={3} aria-hidden="true" /></span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="w-full rounded-[2rem] bg-white p-7 shadow-lift sm:p-10 lg:max-w-xl lg:justify-self-end">
            <h1 className="text-3xl font-extrabold tracking-tight text-navy">{title}</h1>
            {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  );
}
