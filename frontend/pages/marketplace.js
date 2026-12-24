// Secondary marketplace: lihat, buat, batalkan, dan beli listing (BR-08 sampai BR-11).
import { PackageOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { TransactionNotice } from "../components/Notice";
import PageLayout from "../components/PageLayout";
import WalletStatusBar from "../components/WalletStatusBar";
import { useBlockchainTransaction } from "../hooks/useBlockchainTransaction";
import { backendApi } from "../services/backendApi";
import { formatDate, formatEth, parseEthInput, shortAddress, splitResale } from "../services/formatters";
import { buyListing, cancelListing, createListing } from "../services/smartContract";
import { useRequireLogin } from "../state/AuthState";
import { useWallet } from "../state/WalletState";

export default function Marketplace() {
  const { user, ready } = useRequireLogin();
  const wallet = useWallet();
  const [plan, setPlan] = useState(null);
  const [membership, setMembership] = useState(null);
  const [listings, setListings] = useState([]);
  const [priceInput, setPriceInput] = useState("");

  const loadData = useCallback(async () => {
    const [planData, membershipData, listingData] = await Promise.all([backendApi.getPlan(), backendApi.getMyMembership(), backendApi.getListings()]);
    setPlan(planData.plan);
    setMembership(membershipData);
    setListings(listingData.listings);
  }, []);
  useEffect(() => { if (ready) loadData().catch(() => {}); }, [ready, user?.walletAddress, loadData]);
  const transaction = useBlockchainTransaction(loadData);

  if (!ready || !plan || !membership) return <PageLayout />;

  const m = membership;
  const hasActive = m.hasMembership && m.isActive;
  const minSeconds = plan.minResaleDays * 86400;
  const priceWei = parseEthInput(priceInput);
  const canSell = hasActive && !m.isListed && m.remainingSeconds >= minSeconds;
  const preview = priceWei ? splitResale(priceWei, plan.gymShareBps) : null;
  const enabled = wallet.ready && !transaction.busy;

  let sellHint = "";
  if (!m.hasMembership) sellHint = "Anda belum punya membership untuk dijual.";
  else if (!m.isActive) sellHint = "Membership yang sudah kedaluwarsa tidak bisa dijual.";
  else if (m.isListed) sellHint = "Membership Anda sedang dijual.";
  else if (m.remainingSeconds < minSeconds) sellHint = `Sisa masa aktif ${m.remainingDays} hari. Minimal ${plan.minResaleDays} hari untuk dijual.`;

  return (
    <PageLayout title="Secondary Marketplace" subtitle="Jual membership Anda atau beli dari anggota lain. Pembayaran dibagi otomatis oleh smart contract.">
      <WalletStatusBar />
      <div className="mb-4"><TransactionNotice transaction={transaction} /></div>

      <section className="card mb-8">
        <h2 className="text-lg font-bold text-navy">Jual membership saya</h2>
        {canSell ? (
          <div className="mt-4 grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <label className="label" htmlFor="listing-price">Harga jual (ETH)</label>
              <input id="listing-price" className="field max-w-xs" inputMode="decimal" placeholder="contoh: 0.5" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} />
              {preview ? (
                <p className="mt-3 rounded-2xl bg-mist px-4 py-3 text-sm text-navy">
                  Jika terjual: Anda menerima <b>{formatEth(preview.seller)} ETH</b> ({100 - plan.gymShareBps / 100}%), gym menerima <b>{formatEth(preview.gym)} ETH</b> ({plan.gymShareBps / 100}%).
                </p>
              ) : priceInput ? <p className="mt-3 text-sm text-bad">Masukkan harga yang valid (lebih dari 0).</p> : null}
            </div>
            <button className="btn-primary" disabled={!enabled || !priceWei} onClick={() => transaction.run("Pembuatan listing", () => createListing(BigInt(m.tokenId), priceWei)).then(() => setPriceInput(""))}>
              Buat listing
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">{sellHint}</p>
        )}
      </section>

      <h2 className="mb-4 text-lg font-bold text-navy">Listing tersedia</h2>
      {listings.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 py-12 text-center text-muted">
          <PackageOpen size={40} aria-hidden="true" />
          <p>Belum ada listing.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => {
            const split = splitResale(l.priceWei, plan.gymShareBps);
            return (
              <article key={l.tokenId} className="card flex flex-col !p-0 overflow-hidden" data-testid={`listing-${l.tokenId}`}>
                <div className="bg-band flex items-center justify-between px-5 py-3 text-white">
                  <span className="font-extrabold tracking-wide">NFT #{l.tokenId}</span>
                  {l.isMine && <span className="chip bg-sun text-navy">Milik Anda</span>}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <p className="text-3xl font-extrabold tracking-tight text-navy">{formatEth(l.priceWei)} ETH</p>
                  <p className="text-sm text-ink">Berlaku sampai {formatDate(l.expiresAt)} <span className="text-muted">({l.remainingDays} hari lagi)</span></p>
                  <p className="text-xs text-muted">Penjual {shortAddress(l.seller)}. Penjual menerima {formatEth(split.seller)} ETH, gym {formatEth(split.gym)} ETH.</p>
                  <div className="mt-auto space-y-2 pt-2">
                    {l.isMine ? (
                      <>
                        {!l.buyable && <p className="text-sm text-warn">Sisa masa aktif kurang dari {plan.minResaleDays} hari: listing ini tidak bisa dibeli. Batalkan lalu perpanjang.</p>}
                        <button className="btn-danger w-full" disabled={!enabled} onClick={() => transaction.run("Pembatalan listing", () => cancelListing(BigInt(l.tokenId)))}>Batalkan listing</button>
                      </>
                    ) : (
                      <>
                        {hasActive && <p className="text-xs text-warn">Anda sudah punya membership aktif, sehingga tidak bisa membeli.</p>}
                        <button className="btn-primary w-full" disabled={!enabled || hasActive} onClick={() => transaction.run("Pembelian resale", () => buyListing(BigInt(l.tokenId), BigInt(l.priceWei)))}>Beli</button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </PageLayout>
  );
}
