// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title GymMembership (GYMCHAIN)
 * @notice SATU smart contract yang berisi:
 *         1. NFT membership (ERC-721)
 *         2. Aturan masa aktif
 *         3. Marketplace resale + pembagian pembayaran 70:30
 *
 * Pemilik kontrak (owner) = wallet gym = admin:
 *   - menerima 100% pembayaran pembelian/perpanjangan
 *   - menerima 30% dari setiap resale
 *   - boleh mengubah harga membership baru
 *
 * Peta aturan bisnis (BR-xx) ada di komentar di setiap fungsi.
 */
contract GymMembership is ERC721, Ownable, ReentrancyGuard {
    // =====================================================================
    // 1. KONSTANTA (ubah di sini jika dosen minta mengubah aturan)
    // =====================================================================

    /// BR-05, BR-06: durasi membership
    uint256 public constant MEMBERSHIP_DURATION = 365 days;

    /// BR-08, BR-16: sisa masa aktif minimal agar boleh dijual
    uint256 public constant MIN_REMAINING_FOR_RESALE = 30 days;

    /// BR-11: bagian gym dalam basis points (3000 / 10000 = 30%). Penjual = sisanya (70%).
    uint256 public constant GYM_SHARE_BPS = 3000;
    uint256 public constant BPS_DENOMINATOR = 10000;

    // =====================================================================
    // 2. DATA (STATE)
    // =====================================================================

    /// Harga membership baru / perpanjangan, dalam wei (1 ETH = 10^18 wei). BR-12
    uint256 public membershipPrice;

    /// ID token berikutnya yang akan dicetak (mulai dari 1; 0 berarti "tidak ada")
    uint256 private _nextTokenId = 1;

    /// Waktu kedaluwarsa setiap token (unix timestamp, detik). BR-05, BR-10
    mapping(uint256 tokenId => uint256) public expiresAt;

    /// Token yang saat ini dianggap sebagai membership milik sebuah wallet.
    /// 0 = wallet belum punya. Token lama yang sudah kedaluwarsa tetap dimiliki
    /// sebagai arsip tetapi tidak lagi menjadi "current". BR-04, BR-07
    mapping(address wallet => uint256 tokenId) public currentTokenOf;

    struct Listing {
        address seller;
        uint256 price; // wei
        bool active;
    }

    /// Listing resale per token. NFT tetap berada di wallet penjual selama listing.
    mapping(uint256 tokenId => Listing) public listings;

    /// URL dasar metadata NFT, contoh "http://localhost:4000/api/metadata/"
    string private _baseTokenURI;

    /// Penanda internal: transfer hanya sah saat dipanggil dari buyListing. BR-14
    bool private _resaleTransferInProgress;

    // =====================================================================
    // 3. EVENT (dibaca backend untuk mencatat ke database)
    // =====================================================================

    event MembershipPurchased(uint256 indexed tokenId, address indexed buyer, uint256 expiresAt, uint256 price);
    event MembershipRenewed(uint256 indexed tokenId, address indexed owner, uint256 newExpiresAt, uint256 price);
    event ListingCreated(uint256 indexed tokenId, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);
    event ListingSold(
        uint256 indexed tokenId,
        address indexed seller,
        address indexed buyer,
        uint256 price,
        uint256 sellerShare,
        uint256 gymShare,
        uint256 expiresAt
    );
    event PriceUpdated(uint256 oldPrice, uint256 newPrice);

    // =====================================================================
    // 4. CONSTRUCTOR (dijalankan sekali saat deploy)
    // =====================================================================

    /// Yang men-deploy kontrak otomatis menjadi owner (= wallet gym).
    constructor(uint256 initialPrice, string memory baseURI)
        ERC721("GYMCHAIN Membership", "GYMC")
        Ownable(msg.sender)
    {
        require(initialPrice > 0, "Harga harus lebih dari 0");
        membershipPrice = initialPrice;
        _baseTokenURI = baseURI;
    }

    // =====================================================================
    // 5. FUNGSI ADMIN
    // =====================================================================

    /// BR-12, BR-15: admin mengubah harga membership baru. Harga lama pemegang tidak terpengaruh.
    function setMembershipPrice(uint256 newPrice) external onlyOwner {
        require(newPrice > 0, "Harga harus lebih dari 0");
        emit PriceUpdated(membershipPrice, newPrice);
        membershipPrice = newPrice;
    }

    /// Mengubah URL dasar metadata (misal port backend berubah).
    function setBaseURI(string calldata newBaseURI) external onlyOwner {
        _baseTokenURI = newBaseURI;
    }

    /// Dimatikan agar kontrak tidak pernah kehilangan owner (wallet gym).
    function renounceOwnership() public pure override {
        revert("Tidak diizinkan");
    }

    // =====================================================================
    // 6. MEMBERSHIP: BELI BARU DAN PERPANJANG
    // =====================================================================

    /// BR-04, BR-05, BR-15: beli membership baru -> cetak NFT 365 hari.
    /// Ditolak jika wallet masih punya membership AKTIF.
    /// Boleh jika belum punya atau yang lama sudah kedaluwarsa (NFT lama jadi arsip).
    function buyMembership() external payable nonReentrant {
        require(msg.value == membershipPrice, "Jumlah pembayaran harus sama dengan harga");
        require(!hasActiveMembership(msg.sender), "Wallet masih punya membership aktif");

        uint256 tokenId = _nextTokenId++;
        uint256 newExpiry = block.timestamp + MEMBERSHIP_DURATION;

        // Catat data lebih dulu, kirim uang paling akhir (cegah reentrancy)
        expiresAt[tokenId] = newExpiry;
        currentTokenOf[msg.sender] = tokenId;
        _mint(msg.sender, tokenId); // _mint (bukan _safeMint): tidak memanggil kode penerima

        _sendEther(owner(), msg.value); // 100% ke gym

        emit MembershipPurchased(tokenId, msg.sender, newExpiry, msg.value);
    }

    /// BR-06: perpanjang +365 hari.
    ///  - masih aktif  -> ditambah dari tanggal kedaluwarsa lama
    ///  - sudah expired -> dihitung dari waktu transaksi
    /// Tidak boleh saat sedang dilisting (cegah ubah masa aktif barang yang dijual).
    function renewMembership() external payable nonReentrant {
        uint256 tokenId = currentTokenOf[msg.sender];
        require(tokenId != 0, "Wallet belum punya membership");
        require(!listings[tokenId].active, "Batalkan listing sebelum memperpanjang");
        require(msg.value == membershipPrice, "Jumlah pembayaran harus sama dengan harga");

        uint256 startFrom = expiresAt[tokenId] > block.timestamp ? expiresAt[tokenId] : block.timestamp;
        uint256 newExpiry = startFrom + MEMBERSHIP_DURATION;
        expiresAt[tokenId] = newExpiry;

        _sendEther(owner(), msg.value); // 100% ke gym

        emit MembershipRenewed(tokenId, msg.sender, newExpiry, msg.value);
    }

    // =====================================================================
    // 7. MARKETPLACE RESALE
    // =====================================================================

    /// BR-08: buat listing. Syarat: pemilik token "current", masih aktif, sisa >= 30 hari.
    function createListing(uint256 tokenId, uint256 price) external {
        require(ownerOf(tokenId) == msg.sender, "Bukan pemilik token");
        require(currentTokenOf[msg.sender] == tokenId, "Token ini bukan membership aktif wallet");
        require(price > 0, "Harga harus lebih dari 0");
        require(!listings[tokenId].active, "Token sudah dilisting");
        require(_remainingTime(tokenId) >= MIN_REMAINING_FOR_RESALE, "Sisa masa aktif kurang dari 30 hari");

        listings[tokenId] = Listing({seller: msg.sender, price: price, active: true});
        emit ListingCreated(tokenId, msg.sender, price);
    }

    /// Penjual membatalkan listing miliknya.
    function cancelListing(uint256 tokenId) external {
        Listing memory listing = listings[tokenId];
        require(listing.active, "Listing tidak aktif");
        require(listing.seller == msg.sender, "Bukan penjual listing ini");

        delete listings[tokenId];
        emit ListingCancelled(tokenId, msg.sender);
    }

    /// BR-09, BR-10, BR-11, BR-14, BR-16: beli membership dari pengguna lain.
    /// Semua terjadi dalam SATU transaksi: validasi -> bagi uang 70:30 -> pindah NFT.
    /// Jika ada satu langkah gagal, seluruh transaksi dibatalkan (revert).
    function buyListing(uint256 tokenId) external payable nonReentrant {
        Listing memory listing = listings[tokenId];
        require(listing.active, "Listing tidak aktif");
        require(msg.sender != listing.seller, "Tidak boleh membeli listing sendiri");
        require(msg.value == listing.price, "Jumlah pembayaran harus sama dengan harga listing");
        require(_remainingTime(tokenId) >= MIN_REMAINING_FOR_RESALE, "Sisa masa aktif kurang dari 30 hari");
        require(!hasActiveMembership(msg.sender), "Pembeli masih punya membership aktif");

        // Hitung pembagian. Bagian gym dibulatkan ke bawah, penjual mendapat sisanya,
        // sehingga tidak ada wei yang hilang (penjual + gym = harga).
        uint256 gymShare = (listing.price * GYM_SHARE_BPS) / BPS_DENOMINATOR;
        uint256 sellerShare = listing.price - gymShare;

        // EFFECTS: ubah data lebih dulu
        delete listings[tokenId];
        currentTokenOf[listing.seller] = 0;
        currentTokenOf[msg.sender] = tokenId;

        // Pindahkan NFT. expiresAt TIDAK disentuh -> tanggal kedaluwarsa tetap (BR-10)
        _resaleTransferInProgress = true;
        _transfer(listing.seller, msg.sender, tokenId);
        _resaleTransferInProgress = false;

        // INTERACTIONS: kirim uang paling akhir
        _sendEther(listing.seller, sellerShare); // 70%
        _sendEther(owner(), gymShare); // 30%

        emit ListingSold(tokenId, listing.seller, msg.sender, listing.price, sellerShare, gymShare, expiresAt[tokenId]);
    }

    // =====================================================================
    // 8. FUNGSI BACA (gratis, tidak butuh gas)
    // =====================================================================

    /// BR-07: token aktif jika belum melewati waktu kedaluwarsa.
    function isMembershipActive(uint256 tokenId) public view returns (bool) {
        return _remainingTime(tokenId) > 0;
    }

    /// Apakah wallet punya membership aktif? Dipakai untuk BR-04 dan BR-09.
    function hasActiveMembership(address wallet) public view returns (bool) {
        uint256 tokenId = currentTokenOf[wallet];
        return tokenId != 0 && isMembershipActive(tokenId);
    }

    /// Ringkasan satu token, dipakai halaman My Membership dan Verifikasi Akses.
    function getMembershipInfo(uint256 tokenId)
        external
        view
        returns (address tokenOwner, uint256 expiry, uint256 remainingSeconds, bool isActive, bool isListed, uint256 listingPrice)
    {
        tokenOwner = ownerOf(tokenId); // revert jika token tidak ada
        expiry = expiresAt[tokenId];
        remainingSeconds = _remainingTime(tokenId);
        isActive = remainingSeconds > 0;
        isListed = listings[tokenId].active;
        listingPrice = listings[tokenId].price;
    }

    /// Jumlah NFT yang pernah dicetak.
    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    // =====================================================================
    // 9. FUNGSI INTERNAL
    // =====================================================================

    /// Sisa detik sebelum kedaluwarsa (0 jika sudah lewat atau token tidak ada).
    function _remainingTime(uint256 tokenId) internal view returns (uint256) {
        uint256 expiry = expiresAt[tokenId];
        return expiry > block.timestamp ? expiry - block.timestamp : 0;
    }

    /// Kirim ETH; seluruh transaksi dibatalkan jika pengiriman gagal.
    function _sendEther(address to, uint256 amount) internal {
        (bool success, ) = payable(to).call{value: amount}("");
        require(success, "Pengiriman ETH gagal");
    }

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    /// BR-14: blokir semua transfer NFT di luar buyListing.
    /// Pencetakan (mint, dari alamat 0) tetap diizinkan.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        require(from == address(0) || _resaleTransferInProgress, "NFT hanya bisa berpindah lewat marketplace");
        return super._update(to, tokenId, auth);
    }
}
