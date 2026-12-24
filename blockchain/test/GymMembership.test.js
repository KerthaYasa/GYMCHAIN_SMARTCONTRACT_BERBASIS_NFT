// Pengujian smart contract GymMembership.
// Setiap test diberi ID (MB, MK, PY, AD, SC) agar mudah dirujuk di dokumen hasil pengujian.
//   MB = Membership   MK = Marketplace   PY = Payment/Royalti
//   AD = Admin        SC = Security & Logic
import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const DAY = 24 * 60 * 60;
const PRICE = ethers.parseEther("1"); // harga membership baru: 1 ETH
const BASE_URI = "http://localhost:4000/api/metadata/";

// ---------- Fungsi bantu ----------

// Deploy kontrak baru yang bersih untuk setiap test.
// Akun Hardhat: [0] gym/admin, [1] alice, [2] bob, [3] carol, [4] mallory
async function deploy() {
  const [gym, alice, bob, carol, mallory] = await ethers.getSigners();
  const contract = await ethers.deployContract("GymMembership", [PRICE, BASE_URI]);
  return { contract, gym, alice, bob, carol, mallory };
}

const balanceOf = (signer) => ethers.provider.getBalance(signer.address);

// Waktu (timestamp blok) tempat sebuah transaksi dieksekusi
async function timeOf(txResponse) {
  const receipt = await txResponse.wait();
  const block = await ethers.provider.getBlock(receipt.blockNumber);
  return BigInt(block.timestamp);
}

// ---------- MB: Membership ----------
describe("MB - Membership (beli, perpanjang, masa aktif)", function () {
  it("MB-01 pembelian berhasil: NFT dicetak, aktif, 365 hari", async function () {
    const { contract, alice } = await deploy();
    const tx = await contract.connect(alice).buyMembership({ value: PRICE });
    const t = await timeOf(tx);

    expect(await contract.ownerOf(1)).to.equal(alice.address);
    expect(await contract.totalMinted()).to.equal(1n);
    expect(await contract.balanceOf(alice.address)).to.equal(1n);
    expect(await contract.expiresAt(1)).to.equal(t + BigInt(365 * DAY));
    expect(await contract.currentTokenOf(alice.address)).to.equal(1n);
    expect(await contract.isMembershipActive(1)).to.equal(true);
    expect(await contract.hasActiveMembership(alice.address)).to.equal(true);
    await expect(tx).to.emit(contract, "MembershipPurchased");
  });

  it("MB-02 pembayaran pembelian 100% masuk ke wallet gym, saldo kontrak 0", async function () {
    const { contract, gym, alice } = await deploy();
    const gymBefore = await balanceOf(gym);
    await contract.connect(alice).buyMembership({ value: PRICE });
    expect((await balanceOf(gym)) - gymBefore).to.equal(PRICE);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("MB-03 pembayaran kurang, lebih, atau nol ditolak", async function () {
    const { contract, alice } = await deploy();
    const msg = "Jumlah pembayaran harus sama dengan harga";
    await expect(contract.connect(alice).buyMembership({ value: 0n })).to.be.revertedWith(msg);
    await expect(contract.connect(alice).buyMembership({ value: PRICE - 1n })).to.be.revertedWith(msg);
    await expect(contract.connect(alice).buyMembership({ value: PRICE + 1n })).to.be.revertedWith(msg);
    expect(await contract.totalMinted()).to.equal(0n);
  });

  it("MB-04 wallet dengan membership aktif tidak bisa membeli lagi (1 aktif per wallet)", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await expect(contract.connect(alice).buyMembership({ value: PRICE })).to.be.revertedWith(
      "Wallet masih punya membership aktif"
    );
    expect(await contract.totalMinted()).to.equal(1n);
  });

  it("MB-05 NFT kedaluwarsa tetap tersimpan tetapi tidak memberi akses", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(366 * DAY);

    expect(await contract.ownerOf(1)).to.equal(alice.address); // masih tersimpan
    expect(await contract.isMembershipActive(1)).to.equal(false); // tidak aktif
    expect(await contract.hasActiveMembership(alice.address)).to.equal(false);
  });

  it("MB-06 setelah kedaluwarsa boleh membeli baru; NFT lama menjadi arsip", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(366 * DAY);
    await contract.connect(alice).buyMembership({ value: PRICE });

    expect(await contract.balanceOf(alice.address)).to.equal(2n);
    expect(await contract.currentTokenOf(alice.address)).to.equal(2n);
    expect(await contract.isMembershipActive(1)).to.equal(false);
    expect(await contract.isMembershipActive(2)).to.equal(true);
    expect(await contract.hasActiveMembership(alice.address)).to.equal(true);
  });

  it("MB-07 perpanjangan saat masih aktif: +365 hari dari tanggal kedaluwarsa lama", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const oldExpiry = await contract.expiresAt(1);
    await networkHelpers.time.increase(100 * DAY);

    await contract.connect(alice).renewMembership({ value: PRICE });
    expect(await contract.expiresAt(1)).to.equal(oldExpiry + BigInt(365 * DAY));
  });

  it("MB-08 perpanjangan saat sudah kedaluwarsa: +365 hari dari waktu transaksi", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(400 * DAY);

    const tx = await contract.connect(alice).renewMembership({ value: PRICE });
    const t = await timeOf(tx);
    expect(await contract.expiresAt(1)).to.equal(t + BigInt(365 * DAY));
    expect(await contract.hasActiveMembership(alice.address)).to.equal(true);
    expect(await contract.ownerOf(1)).to.equal(alice.address); // token ID sama
  });

  it("MB-09 perpanjangan ditolak tanpa membership atau dengan pembayaran salah", async function () {
    const { contract, alice, bob } = await deploy();
    await expect(contract.connect(bob).renewMembership({ value: PRICE })).to.be.revertedWith(
      "Wallet belum punya membership"
    );
    await contract.connect(alice).buyMembership({ value: PRICE });
    await expect(contract.connect(alice).renewMembership({ value: PRICE - 1n })).to.be.revertedWith(
      "Jumlah pembayaran harus sama dengan harga"
    );
  });

  it("MB-10 pembayaran perpanjangan 100% masuk ke wallet gym", async function () {
    const { contract, gym, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const gymBefore = await balanceOf(gym);
    await contract.connect(alice).renewMembership({ value: PRICE });
    expect((await balanceOf(gym)) - gymBefore).to.equal(PRICE);
  });

  it("MB-11 perpanjangan ditolak saat sedang dilisting, berhasil setelah listing dibatalkan", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(alice).renewMembership({ value: PRICE })).to.be.revertedWith(
      "Batalkan listing sebelum memperpanjang"
    );
    await contract.connect(alice).cancelListing(1);
    await contract.connect(alice).renewMembership({ value: PRICE });
    expect(await contract.hasActiveMembership(alice.address)).to.equal(true);
  });

  it("MB-12 perpanjangan hanya berlaku untuk NFT 'current', NFT arsip tidak berubah", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(366 * DAY);
    await contract.connect(alice).buyMembership({ value: PRICE }); // token 2 menjadi current
    const archiveExpiry = await contract.expiresAt(1);

    await contract.connect(alice).renewMembership({ value: PRICE });
    expect(await contract.expiresAt(1)).to.equal(archiveExpiry); // arsip tidak berubah
    expect(await contract.isMembershipActive(1)).to.equal(false);
  });

  it("MB-13 tokenURI = base URL + token ID; token yang tidak ada ditolak", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    expect(await contract.tokenURI(1)).to.equal(BASE_URI + "1");
    await expect(contract.tokenURI(99)).to.be.revert(ethers);
  });
});

// ---------- MK: Marketplace ----------
describe("MK - Secondary Marketplace", function () {
  it("MK-01 listing berhasil dibuat saat aktif dan sisa >= 30 hari", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const price = ethers.parseEther("2");
    await expect(contract.connect(alice).createListing(1, price))
      .to.emit(contract, "ListingCreated")
      .withArgs(1n, alice.address, price);

    const listing = await contract.listings(1);
    expect(listing.active).to.equal(true);
    expect(listing.price).to.equal(price);
    expect(listing.seller).to.equal(alice.address);
    expect(await contract.ownerOf(1)).to.equal(alice.address); // NFT masih di penjual
  });

  it("MK-02 listing ditolak jika sisa masa aktif < 30 hari; diterima jika > 30 hari", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(340 * DAY); // sisa ~25 hari
    await expect(contract.connect(alice).createListing(1, PRICE)).to.be.revertedWith(
      "Sisa masa aktif kurang dari 30 hari"
    );

    await contract.connect(bob).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(334 * DAY); // sisa ~31 hari
    await contract.connect(bob).createListing(2, PRICE);
    expect((await contract.listings(2)).active).to.equal(true);
  });

  it("MK-03 listing ditolak jika membership sudah kedaluwarsa", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(366 * DAY);
    await expect(contract.connect(alice).createListing(1, PRICE)).to.be.revertedWith(
      "Sisa masa aktif kurang dari 30 hari"
    );
  });

  it("MK-04 listing ditolak: bukan pemilik, harga 0, listing ganda, token tidak ada", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await expect(contract.connect(bob).createListing(1, PRICE)).to.be.revertedWith("Bukan pemilik token");
    await expect(contract.connect(alice).createListing(1, 0n)).to.be.revertedWith("Harga harus lebih dari 0");
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(alice).createListing(1, PRICE)).to.be.revertedWith("Token sudah dilisting");
    await expect(contract.connect(alice).createListing(99, PRICE)).to.be.revert(ethers);
  });

  it("MK-05 NFT arsip (bukan current) tidak bisa dilisting", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(366 * DAY);
    await contract.connect(alice).buyMembership({ value: PRICE }); // token 2 current
    await expect(contract.connect(alice).createListing(1, PRICE)).to.be.revertedWith(
      "Token ini bukan membership aktif wallet"
    );
  });

  it("MK-06 pembatalan listing: hanya penjual, hanya listing aktif", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await expect(contract.connect(alice).cancelListing(1)).to.be.revertedWith("Listing tidak aktif");
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(bob).cancelListing(1)).to.be.revertedWith("Bukan penjual listing ini");
    await expect(contract.connect(alice).cancelListing(1)).to.emit(contract, "ListingCancelled").withArgs(1n, alice.address);
    expect((await contract.listings(1)).active).to.equal(false);
  });

  it("MK-07 pembelian resale: NFT pindah ke pembeli, ID dan tanggal kedaluwarsa sama", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const expiryBefore = await contract.expiresAt(1);
    await networkHelpers.time.increase(50 * DAY);
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).buyListing(1, { value: PRICE });

    expect(await contract.ownerOf(1)).to.equal(bob.address); // pindah
    expect(await contract.expiresAt(1)).to.equal(expiryBefore); // tanggal tidak berubah (BR-10)
    expect(await contract.currentTokenOf(bob.address)).to.equal(1n);
    expect(await contract.currentTokenOf(alice.address)).to.equal(0n);
    expect(await contract.hasActiveMembership(bob.address)).to.equal(true);
    expect(await contract.hasActiveMembership(alice.address)).to.equal(false);
    expect((await contract.listings(1)).active).to.equal(false);
    expect(await contract.totalMinted()).to.equal(1n); // tidak ada NFT baru
  });

  it("MK-08 pembeli yang masih punya membership aktif ditolak", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(bob).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(bob).buyListing(1, { value: PRICE })).to.be.revertedWith(
      "Pembeli masih punya membership aktif"
    );
    expect(await contract.ownerOf(1)).to.equal(alice.address);
  });

  it("MK-09 pembeli dengan membership KEDALUWARSA boleh membeli; NFT lamanya jadi arsip", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(bob).buyMembership({ value: PRICE }); // token 1, kedaluwarsa nanti
    await networkHelpers.time.increase(300 * DAY);
    await contract.connect(alice).buyMembership({ value: PRICE }); // token 2
    await networkHelpers.time.increase(100 * DAY); // bob sudah expired, alice sisa ~265 hari
    expect(await contract.hasActiveMembership(bob.address)).to.equal(false);

    await contract.connect(alice).createListing(2, PRICE);
    await contract.connect(bob).buyListing(2, { value: PRICE });

    expect(await contract.ownerOf(2)).to.equal(bob.address);
    expect(await contract.balanceOf(bob.address)).to.equal(2n); // token 1 (arsip) + token 2
    expect(await contract.currentTokenOf(bob.address)).to.equal(2n);
    expect(await contract.hasActiveMembership(bob.address)).to.equal(true);
  });

  it("MK-10 penjual tidak bisa membeli listing miliknya sendiri", async function () {
    const { contract, alice } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(alice).buyListing(1, { value: PRICE })).to.be.revertedWith(
      "Tidak boleh membeli listing sendiri"
    );
  });

  it("MK-11 listing tidak bisa dibeli dua kali", async function () {
    const { contract, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).buyListing(1, { value: PRICE });
    await expect(contract.connect(carol).buyListing(1, { value: PRICE })).to.be.revertedWith("Listing tidak aktif");
    expect(await contract.ownerOf(1)).to.equal(bob.address);
  });

  it("MK-12 pembelian resale dengan jumlah ETH salah ditolak; listing tidak aktif/tidak ada ditolak", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, ethers.parseEther("2"));
    const msg = "Jumlah pembayaran harus sama dengan harga listing";
    await expect(contract.connect(bob).buyListing(1, { value: PRICE })).to.be.revertedWith(msg);
    await expect(contract.connect(bob).buyListing(1, { value: ethers.parseEther("3") })).to.be.revertedWith(msg);
    await expect(contract.connect(bob).buyListing(1, { value: 0n })).to.be.revertedWith(msg);
    await expect(contract.connect(bob).buyListing(99, { value: PRICE })).to.be.revertedWith("Listing tidak aktif");
  });

  it("MK-13 (BR-16) pembelian ditolak jika sisa masa aktif turun di bawah 30 hari setelah listing dibuat", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await networkHelpers.time.increase(320 * DAY); // sisa ~45 hari
    await contract.connect(alice).createListing(1, PRICE);
    await networkHelpers.time.increase(20 * DAY); // sisa ~25 hari
    await expect(contract.connect(bob).buyListing(1, { value: PRICE })).to.be.revertedWith(
      "Sisa masa aktif kurang dari 30 hari"
    );
    // listing basi masih bisa dibatalkan penjual
    await contract.connect(alice).cancelListing(1);
    expect((await contract.listings(1)).active).to.equal(false);
  });

  it("MK-14 penjual yang sudah menjual bisa membeli membership baru", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).buyListing(1, { value: PRICE });

    await contract.connect(alice).buyMembership({ value: PRICE }); // alice kini tanpa NFT
    expect(await contract.ownerOf(2)).to.equal(alice.address);
    expect(await contract.hasActiveMembership(alice.address)).to.equal(true);
  });

  it("MK-15 pemilik baru bisa memperpanjang NFT hasil resale", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const expiry = await contract.expiresAt(1);
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).buyListing(1, { value: PRICE });
    await contract.connect(bob).renewMembership({ value: PRICE });
    expect(await contract.expiresAt(1)).to.equal(expiry + BigInt(365 * DAY));
    await expect(contract.connect(alice).renewMembership({ value: PRICE })).to.be.revertedWith(
      "Wallet belum punya membership"
    );
  });

  it("MK-16 (BR-14) transfer NFT di luar marketplace diblokir", async function () {
    const { contract, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const msg = "NFT hanya bisa berpindah lewat marketplace";

    await expect(contract.connect(alice).transferFrom(alice.address, bob.address, 1)).to.be.revertedWith(msg);
    await expect(
      contract.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1)
    ).to.be.revertedWith(msg);

    // Pihak yang diberi izin (approve / setApprovalForAll) juga tidak bisa
    await contract.connect(alice).approve(carol.address, 1);
    await expect(contract.connect(carol).transferFrom(alice.address, carol.address, 1)).to.be.revertedWith(msg);
    await contract.connect(alice).setApprovalForAll(carol.address, true);
    await expect(contract.connect(carol).transferFrom(alice.address, carol.address, 1)).to.be.revertedWith(msg);

    expect(await contract.ownerOf(1)).to.equal(alice.address);
  });
});

// ---------- PY: Payment dan royalti ----------
describe("PY - Payment dan pembagian 70:30", function () {
  it("PY-01 resale 2 ETH: penjual +1,4 ETH, gym +0,6 ETH, pembeli -2 ETH - gas", async function () {
    const { contract, gym, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const resalePrice = ethers.parseEther("2");
    await contract.connect(alice).createListing(1, resalePrice);

    const aliceBefore = await balanceOf(alice);
    const gymBefore = await balanceOf(gym);
    const bobBefore = await balanceOf(bob);

    const tx = await contract.connect(bob).buyListing(1, { value: resalePrice });
    const receipt = await tx.wait();

    expect((await balanceOf(alice)) - aliceBefore).to.equal(ethers.parseEther("1.4")); // 70%
    expect((await balanceOf(gym)) - gymBefore).to.equal(ethers.parseEther("0.6")); // 30%
    expect(bobBefore - (await balanceOf(bob))).to.equal(resalePrice + receipt.fee); // harga + gas
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("PY-02 event ListingSold mencatat bagian penjual & gym yang benar", async function () {
    const { contract, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const expiry = await contract.expiresAt(1);
    const resalePrice = ethers.parseEther("2");
    await contract.connect(alice).createListing(1, resalePrice);
    await expect(contract.connect(bob).buyListing(1, { value: resalePrice }))
      .to.emit(contract, "ListingSold")
      .withArgs(1n, alice.address, bob.address, resalePrice, ethers.parseEther("1.4"), ethers.parseEther("0.6"), expiry);
  });

  it("PY-03 harga yang tidak habis dibagi: tidak ada wei hilang (penjual + gym = harga)", async function () {
    const { contract, gym, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    const odd = 12345n; // 30% = 3703,5 -> gym 3703, penjual 8642
    await contract.connect(alice).createListing(1, odd);

    const aliceBefore = await balanceOf(alice);
    const gymBefore = await balanceOf(gym);
    await contract.connect(bob).buyListing(1, { value: odd });
    const sellerGot = (await balanceOf(alice)) - aliceBefore;
    const gymGot = (await balanceOf(gym)) - gymBefore;

    expect(gymGot).to.equal(3703n);
    expect(sellerGot).to.equal(8642n);
    expect(sellerGot + gymGot).to.equal(odd);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("PY-04 transaksi gagal: tidak ada ETH berpindah (hanya gas pembeli)", async function () {
    const { contract, gym, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(bob).buyMembership({ value: PRICE }); // bob aktif -> pembelian akan gagal
    await contract.connect(alice).createListing(1, PRICE);

    const aliceBefore = await balanceOf(alice);
    const gymBefore = await balanceOf(gym);
    await expect(contract.connect(bob).buyListing(1, { value: PRICE })).to.be.revert(ethers);

    expect(await balanceOf(alice)).to.equal(aliceBefore);
    expect(await balanceOf(gym)).to.equal(gymBefore);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("PY-05 tidak ada pembayaran ganda: pembelian kedua gagal dan saldo tidak berubah", async function () {
    const { contract, gym, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).buyListing(1, { value: PRICE });

    const aliceBefore = await balanceOf(alice);
    const gymBefore = await balanceOf(gym);
    await expect(contract.connect(carol).buyListing(1, { value: PRICE })).to.be.revert(ethers);
    expect(await balanceOf(alice)).to.equal(aliceBefore);
    expect(await balanceOf(gym)).to.equal(gymBefore);
  });

  it("PY-06 bagian gym mengikuti owner kontrak saat ini (jika wallet gym diganti)", async function () {
    const { contract, gym, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(gym).transferOwnership(carol.address); // carol jadi wallet gym baru
    await contract.connect(alice).createListing(1, PRICE);

    const gymBefore = await balanceOf(gym);
    const carolBefore = await balanceOf(carol);
    await contract.connect(bob).buyListing(1, { value: PRICE });
    expect((await balanceOf(carol)) - carolBefore).to.equal(ethers.parseEther("0.3"));
    expect(await balanceOf(gym)).to.equal(gymBefore);
  });
});

// ---------- AD: Admin ----------
describe("AD - Fungsi admin dan pemeriksaan status", function () {
  it("AD-01 owner mengubah harga; pembelian berikutnya memakai harga baru", async function () {
    const { contract, gym, alice } = await deploy();
    const newPrice = ethers.parseEther("2");
    await expect(contract.connect(gym).setMembershipPrice(newPrice))
      .to.emit(contract, "PriceUpdated")
      .withArgs(PRICE, newPrice);
    expect(await contract.membershipPrice()).to.equal(newPrice);

    await expect(contract.connect(alice).buyMembership({ value: PRICE })).to.be.revertedWith(
      "Jumlah pembayaran harus sama dengan harga"
    );
    await contract.connect(alice).buyMembership({ value: newPrice });
    expect(await contract.ownerOf(1)).to.equal(alice.address);
  });

  it("AD-02 non-owner tidak bisa mengubah harga atau base URI", async function () {
    const { contract, alice } = await deploy();
    await expect(contract.connect(alice).setMembershipPrice(1n)).to.be.revertedWithCustomError(
      contract,
      "OwnableUnauthorizedAccount"
    );
    await expect(contract.connect(alice).setBaseURI("http://x/")).to.be.revertedWithCustomError(
      contract,
      "OwnableUnauthorizedAccount"
    );
    expect(await contract.membershipPrice()).to.equal(PRICE);
  });

  it("AD-03 harga 0 ditolak (setter maupun constructor)", async function () {
    const { contract, gym } = await deploy();
    await expect(contract.connect(gym).setMembershipPrice(0n)).to.be.revertedWith("Harga harus lebih dari 0");
    await expect(ethers.deployContract("GymMembership", [0n, BASE_URI])).to.be.revertedWith(
      "Harga harus lebih dari 0"
    );
  });

  it("AD-04 perubahan harga tidak memengaruhi listing yang sudah ada", async function () {
    const { contract, gym, alice, bob } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(gym).setMembershipPrice(ethers.parseEther("5"));
    await contract.connect(bob).buyListing(1, { value: PRICE }); // tetap harga listing
    expect(await contract.ownerOf(1)).to.equal(bob.address);
  });

  it("AD-05 renounceOwnership dimatikan agar kontrak selalu punya wallet gym", async function () {
    const { contract, gym } = await deploy();
    await expect(contract.connect(gym).renounceOwnership()).to.be.revertedWith("Tidak diizinkan");
    expect(await contract.owner()).to.equal(gym.address);
  });

  it("AD-06 pemeriksaan status akses: getMembershipInfo dan hasActiveMembership", async function () {
    const { contract, alice, bob } = await deploy();
    expect(await contract.hasActiveMembership(bob.address)).to.equal(false); // belum punya

    await contract.connect(alice).buyMembership({ value: PRICE });
    let info = await contract.getMembershipInfo(1);
    expect(info.tokenOwner).to.equal(alice.address);
    expect(info.isActive).to.equal(true);
    expect(info.isListed).to.equal(false);
    expect(info.remainingSeconds).to.be.greaterThan(BigInt(364 * DAY));

    await contract.connect(alice).createListing(1, PRICE);
    info = await contract.getMembershipInfo(1);
    expect(info.isListed).to.equal(true);
    expect(info.listingPrice).to.equal(PRICE);

    await networkHelpers.time.increase(366 * DAY);
    info = await contract.getMembershipInfo(1);
    expect(info.isActive).to.equal(false);
    expect(info.remainingSeconds).to.equal(0n);

    await expect(contract.getMembershipInfo(99)).to.be.revert(ethers); // token tidak ada
  });
});

// ---------- SC: Security dan logic ----------
describe("SC - Security dan edge case", function () {
  it("SC-01 serangan reentrancy oleh penjual jahat GAGAL", async function () {
    const { contract, alice, bob } = await deploy();
    const attacker = await ethers.deployContract("ReentrancyAttacker", [await contract.getAddress()]);
    const resalePrice = ethers.parseEther("10");

    // kontrak penyerang membeli membership dan melisting dengan harga 10 ETH
    await attacker.connect(alice).buyAndList(resalePrice, { value: PRICE });
    // saat menerima 7 ETH, penyerang mencoba beli membership & batalkan listing di tengah transaksi
    await contract.connect(bob).buyListing(1, { value: resalePrice });

    expect(await attacker.reenterBuyBlocked()).to.equal(true); // dicegah ReentrancyGuard
    expect(await attacker.reenterBuySucceeded()).to.equal(false);
    expect(await attacker.reenterCancelBlocked()).to.equal(true); // listing sudah dihapus lebih dulu
    // penjualan tetap selesai dengan benar
    expect(await contract.ownerOf(1)).to.equal(bob.address);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
    expect(await ethers.provider.getBalance(await attacker.getAddress())).to.equal(ethers.parseEther("7"));
  });

  it("SC-02 penerima yang menolak ETH membatalkan seluruh transaksi (atomik)", async function () {
    const { contract, gym, alice, bob } = await deploy();
    const attacker = await ethers.deployContract("ReentrancyAttacker", [await contract.getAddress()]);
    await attacker.connect(alice).buyAndList(PRICE, { value: PRICE });
    await attacker.setRejectPayments(true);

    const gymBefore = await balanceOf(gym);
    await expect(contract.connect(bob).buyListing(1, { value: PRICE })).to.be.revertedWith("Pengiriman ETH gagal");

    // tidak ada yang berubah: NFT tetap di penjual, listing aktif, gym tidak menerima apa pun
    expect(await contract.ownerOf(1)).to.equal(await attacker.getAddress());
    expect((await contract.listings(1)).active).to.equal(true);
    expect(await balanceOf(gym)).to.equal(gymBefore);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("SC-03 akun tidak berwenang tidak bisa membatalkan listing atau melisting token orang lain", async function () {
    const { contract, alice, mallory } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await expect(contract.connect(mallory).cancelListing(1)).to.be.revertedWith("Bukan penjual listing ini");
    await expect(contract.connect(mallory).createListing(1, 1n)).to.be.revertedWith("Bukan pemilik token");
    expect((await contract.listings(1)).active).to.equal(true);
  });

  it("SC-04 invarian: currentTokenOf selalu menunjuk NFT yang benar-benar dimiliki wallet itu", async function () {
    const { contract, gym, alice, bob, carol, mallory } = await deploy();
    const wallets = [alice, bob, carol, mallory];

    await contract.connect(alice).buyMembership({ value: PRICE }); // token 1
    await contract.connect(bob).buyMembership({ value: PRICE }); // token 2
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(carol).buyListing(1, { value: PRICE }); // carol dapat token 1
    await networkHelpers.time.increase(366 * DAY);
    await contract.connect(bob).buyMembership({ value: PRICE }); // token 3, token 2 jadi arsip
    await contract.connect(mallory).buyMembership({ value: PRICE }); // token 4
    await contract.connect(alice).buyMembership({ value: PRICE }); // token 5

    for (const w of wallets) {
      const current = await contract.currentTokenOf(w.address);
      if (current !== 0n) {
        expect(await contract.ownerOf(current)).to.equal(w.address);
      }
    }
    expect(await contract.totalMinted()).to.equal(5n);
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("SC-05 parameter tidak valid: token ID 0 dan token yang belum dicetak", async function () {
    const { contract, alice } = await deploy();
    await expect(contract.connect(alice).createListing(0, PRICE)).to.be.revert(ethers);
    await expect(contract.connect(alice).buyListing(0, { value: PRICE })).to.be.revertedWith("Listing tidak aktif");
    await expect(contract.ownerOf(1)).to.be.revert(ethers);
  });
});

// ---------- CC: Konkurensi dan pembelian ganda ----------
// Mensimulasikan dua transaksi yang masuk ke BLOK YANG SAMA (automine dimatikan sementara).
describe("CC - Konkurensi dan pembelian ganda", function () {
  // Mengirim beberapa transaksi tanpa menambangnya, lalu menambang semuanya dalam satu blok
  async function sendInSameBlock(sendFns) {
    await ethers.provider.send("evm_setAutomine", [false]);
    try {
      const txs = [];
      for (const send of sendFns) txs.push(await send());
      await ethers.provider.send("evm_mine", []);
      const statuses = [];
      for (const tx of txs) statuses.push((await ethers.provider.getTransactionReceipt(tx.hash)).status);
      return statuses; // 1 = berhasil, 0 = gagal (revert)
    } finally {
      await ethers.provider.send("evm_setAutomine", [true]);
    }
  }
  const GAS = { gasLimit: 600000 }; // gas tetap agar estimasi tidak menolak transaksi yang akan gagal

  it("CC-01 dua pembeli membeli listing yang sama di blok yang sama: hanya SATU berhasil", async function () {
    const { contract, gym, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    const gymBefore = await balanceOf(gym);
    const aliceBefore = await balanceOf(alice);

    const statuses = await sendInSameBlock([
      () => contract.connect(bob).buyListing(1, { value: PRICE, ...GAS }),
      () => contract.connect(carol).buyListing(1, { value: PRICE, ...GAS }),
    ]);

    expect(statuses).to.deep.equal([1, 0]); // yang pertama menang, yang kedua gagal
    expect(await contract.ownerOf(1)).to.equal(bob.address);
    expect((await balanceOf(gym)) - gymBefore).to.equal(ethers.parseEther("0.3")); // dibayar sekali
    expect((await balanceOf(alice)) - aliceBefore).to.equal(ethers.parseEther("0.7"));
    expect(await ethers.provider.getBalance(await contract.getAddress())).to.equal(0n);
  });

  it("CC-02 wallet yang sama membeli membership dua kali di blok yang sama: hanya satu NFT", async function () {
    const { contract, alice } = await deploy();
    const statuses = await sendInSameBlock([
      () => contract.connect(alice).buyMembership({ value: PRICE, ...GAS }),
      () => contract.connect(alice).buyMembership({ value: PRICE, ...GAS }),
    ]);
    expect(statuses).to.deep.equal([1, 0]);
    expect(await contract.totalMinted()).to.equal(1n);
    expect(await contract.balanceOf(alice.address)).to.equal(1n);
  });

  it("CC-03 penjual membatalkan dan pembeli membeli di blok yang sama: hasilnya selalu konsisten", async function () {
    for (const cancelFirst of [true, false]) {
      const { contract, gym, alice, bob } = await deploy();
      await contract.connect(alice).buyMembership({ value: PRICE });
      await contract.connect(alice).createListing(1, PRICE);
      const gymBefore = await balanceOf(gym);

      const cancel = () => contract.connect(alice).cancelListing(1, GAS);
      const buy = () => contract.connect(bob).buyListing(1, { value: PRICE, ...GAS });
      const statuses = await sendInSameBlock(cancelFirst ? [cancel, buy] : [buy, cancel]);

      const cancelOk = statuses[cancelFirst ? 0 : 1] === 1;
      const buyOk = statuses[cancelFirst ? 1 : 0] === 1;
      expect(cancelOk !== buyOk).to.equal(true); // tepat satu yang berhasil, tidak pernah keduanya
      if (buyOk) {
        expect(await contract.ownerOf(1)).to.equal(bob.address);
        expect((await balanceOf(gym)) - gymBefore).to.equal(ethers.parseEther("0.3"));
      } else {
        expect(await contract.ownerOf(1)).to.equal(alice.address);
        expect(await balanceOf(gym)).to.equal(gymBefore); // tidak ada pembayaran
      }
    }
  });

  it("CC-04 pembeli yang sama membeli dua listing berbeda di blok yang sama: hanya satu berhasil", async function () {
    const { contract, alice, bob, carol } = await deploy();
    await contract.connect(alice).buyMembership({ value: PRICE });
    await contract.connect(bob).buyMembership({ value: PRICE });
    await contract.connect(alice).createListing(1, PRICE);
    await contract.connect(bob).createListing(2, PRICE);

    const statuses = await sendInSameBlock([
      () => contract.connect(carol).buyListing(1, { value: PRICE, ...GAS }),
      () => contract.connect(carol).buyListing(2, { value: PRICE, ...GAS }),
    ]);
    expect(statuses).to.deep.equal([1, 0]); // carol hanya boleh punya satu membership aktif
    expect(await contract.balanceOf(carol.address)).to.equal(1n);
    expect((await contract.listings(2)).active).to.equal(true); // listing kedua tetap utuh
  });
});
