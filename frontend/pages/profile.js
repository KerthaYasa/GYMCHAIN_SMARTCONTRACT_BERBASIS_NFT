// Profil akun dan wallet: status koneksi, saldo ETH (langsung dari blockchain), hubungkan/putuskan MetaMask, logout.
import { CheckCircle2, Circle } from "lucide-react";
import { useRouter } from "next/router";
import BalanceCard from "../components/BalanceCard";
import Notice from "../components/Notice";
import PageLayout from "../components/PageLayout";
import WalletStatusBar from "../components/WalletStatusBar";
import { useAuth, useRequireLogin } from "../state/AuthState";
import { useWallet } from "../state/WalletState";

function ChecklistItem({ done, children }) {
  const Icon = done ? CheckCircle2 : Circle;
  return (
    <li className={`flex items-center gap-3 text-sm ${done ? "text-ink" : "text-muted"}`}>
      <Icon size={20} className={done ? "text-ok" : "text-line"} aria-hidden="true" />
      {children}
    </li>
  );
}

export default function Profile() {
  const { user, ready } = useRequireLogin();
  const { logout } = useAuth();
  const wallet = useWallet();
  const router = useRouter();
  if (!ready) return <PageLayout />;

  const balanceAddress = user.walletAddress ?? wallet.account;

  return (
    <PageLayout title="Profile & Wallet" subtitle="Akun Anda, status koneksi MetaMask, dan saldo ETH.">
      <WalletStatusBar />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="text-lg font-bold text-navy">Akun</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted">Nama</dt><dd className="font-semibold">{user.name}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="font-semibold">{user.email}</dd></div>
          </dl>
          <button className="btn-outline mt-5" onClick={async () => { await logout(); router.push("/login"); }}>Logout</button>
        </section>

        <BalanceCard
          address={balanceAddress}
          title="Saldo ETH wallet Anda"
          note="Angka ini dibaca langsung dari node blockchain, bukan dari tampilan MetaMask. Perubahan (menerima atau membayar ETH) tampil otomatis."
        />

        <section className="card lg:col-span-2">
          <h2 className="text-lg font-bold text-navy">Status koneksi wallet</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            <ChecklistItem done={wallet.status !== "no-metamask"}>MetaMask terpasang di browser</ChecklistItem>
            <ChecklistItem done={Boolean(wallet.account)}>Akun MetaMask dihubungkan ke website</ChecklistItem>
            <ChecklistItem done={wallet.chainId === wallet.expectedChainId}>Jaringan Hardhat Local (chain ID {wallet.expectedChainId})</ChecklistItem>
            <ChecklistItem done={Boolean(user.walletAddress)}>Wallet terdaftar di akun Anda</ChecklistItem>
            <ChecklistItem done={Boolean(wallet.account) && wallet.account === user.walletAddress}>Akun MetaMask aktif cocok dengan wallet terdaftar</ChecklistItem>
          </ul>
          <div className="mt-5 space-y-1.5 rounded-2xl bg-mist p-4 text-sm">
            <p><span className="text-muted">Wallet terdaftar:</span> <span className="break-all font-mono text-xs">{user.walletAddress ?? "belum ada"}</span></p>
            <p><span className="text-muted">Akun MetaMask aktif:</span> <span className="break-all font-mono text-xs">{wallet.account ?? "tidak terhubung"}</span></p>
          </div>
          {user.walletAddress && <div className="mt-4"><Notice>Wallet terikat permanen ke akun ini (satu akun, satu wallet).</Notice></div>}
          <div className="mt-5 flex flex-wrap gap-2">
            {!wallet.account ? (
              <button className="btn-primary" onClick={wallet.connect} disabled={wallet.busy || wallet.status === "no-metamask"}>Connect wallet</button>
            ) : (
              <button className="btn-outline" onClick={wallet.disconnect}>Disconnect wallet</button>
            )}
          </div>
          {wallet.account && <p className="mt-3 text-xs text-muted">Disconnect hanya melupakan koneksi di aplikasi ini. Untuk mencabut izin sepenuhnya, putuskan situs ini di pengaturan MetaMask.</p>}
        </section>
      </div>
    </PageLayout>
  );
}
