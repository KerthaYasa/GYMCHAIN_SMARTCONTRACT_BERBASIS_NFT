// Kaki halaman.
import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-6">
        <Logo />
        <p>Prototipe Teknologi dan Pemrograman Blockchain · Jaringan lokal Hardhat dengan ETH simulasi</p>
      </div>
    </footer>
  );
}
