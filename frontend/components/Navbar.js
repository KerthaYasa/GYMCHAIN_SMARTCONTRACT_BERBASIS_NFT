// Bilah navigasi atas. Susunan mengikuti pola: logo di kiri, menu di tengah, tombol/akun di kanan.
// Menu menyesuaikan siapa yang login (tamu, member, atau admin).
import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { useAuth } from "../state/AuthState";
import { useWallet } from "../state/WalletState";
import { useWalletBalance } from "../hooks/useWalletBalance";
import { formatEthReadable, shortAddress } from "../services/formatters";
import Logo from "./Logo";

const GUEST_MENU = [
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/#aturan", label: "Aturan" },
];
const MEMBER_MENU = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/my-membership", label: "My Membership" },
  { href: "/buy", label: "Buy Membership" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/profile", label: "Profile & Wallet" },
];
const ADMIN_MENU = [
  { href: "/admin", label: "Admin Dashboard" },
  { href: "/admin/manage", label: "Manage Membership" },
];

/** Lencana kecil: titik status + alamat wallet + saldo ETH (dibaca langsung dari blockchain). */
function WalletBadge() {
  const { user } = useAuth();
  const wallet = useWallet();
  const address = user?.walletAddress ?? wallet.account;
  const { balanceWei, failed } = useWalletBalance(address);
  if (!address) return null;

  const isAdmin = user?.role === "admin";
  const healthy = isAdmin ? wallet.chainId === wallet.expectedChainId : wallet.ready;
  const content = (
    <>
      <span className={`size-2.5 rounded-full ${healthy ? "bg-ok" : "bg-warn"}`} aria-hidden="true" />
      <span className="font-mono text-xs text-muted">{shortAddress(address)}</span>
      <span className="text-sm font-bold text-navy">
        {failed ? "node mati" : balanceWei === null ? "…" : `${formatEthReadable(balanceWei, 2)} ETH`}
      </span>
    </>
  );
  const className = "inline-flex items-center gap-2 rounded-full border border-line bg-mist px-3.5 py-2";
  return isAdmin ? (
    <span className={className} title={address}>{content}</span>
  ) : (
    <Link href="/profile" className={`${className} hover:border-brand`} title={`${address} (klik untuk detail saldo)`}>{content}</Link>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menu = user?.role === "admin" ? ADMIN_MENU : user ? MEMBER_MENU : GUEST_MENU;

  const handleLogout = async () => {
    await logout();
    setOpen(false);
    router.push("/login");
  };

  const linkClass = (active) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition ${active ? "bg-mist text-navy" : "text-muted hover:bg-mist hover:text-navy"}`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href={user ? (user.role === "admin" ? "/admin" : "/dashboard") : "/"} aria-label="GYMCHAIN, ke halaman utama">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Menu utama">
          {menu.map((item) => (
            <Link key={item.href} href={item.href} aria-current={router.pathname === item.href ? "page" : undefined} className={linkClass(router.pathname === item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block"><WalletBadge /></div>
          {user ? (
            <button onClick={handleLogout} aria-label="Logout" className="btn-outline !px-4">
              <LogOut size={16} aria-hidden="true" />
              <span className="hidden md:inline">Logout</span>
            </button>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/login" className="btn-outline">Masuk</Link>
              <Link href="/register" className="btn-primary">Daftar</Link>
            </div>
          )}
          <button className="btn-outline !px-3 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Buka menu">
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-white px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Menu seluler">
            {menu.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={linkClass(router.pathname === item.href)}>
                {item.label}
              </Link>
            ))}
            {!user && (
              <div className="mt-2 flex gap-2">
                <Link href="/login" onClick={() => setOpen(false)} className="btn-outline flex-1">Masuk</Link>
                <Link href="/register" onClick={() => setOpen(false)} className="btn-primary flex-1">Daftar</Link>
              </div>
            )}
          </nav>
          <div className="mt-3 sm:hidden"><WalletBadge /></div>
        </div>
      )}
    </header>
  );
}
