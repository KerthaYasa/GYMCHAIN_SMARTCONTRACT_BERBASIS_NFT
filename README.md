# GYMCHAIN

Prototipe keanggotaan gym berbasis NFT (ERC-721). Setiap membership adalah satu NFT dengan masa aktif yang dicatat di blockchain. Anggota dapat menjualnya kembali lewat marketplace internal, dan hasil penjualan otomatis dibagi **70% untuk penjual** dan **30% untuk gym**.

![Halaman utama](docs/screenshots/landing.png)

## Anggota Kelompok 10

| Nama | NIM |
| :--- | :--- |
| I Komang Cahya Kertha Yasa | 2405551034 |
| Trio Suro Wibowo | 2405551168 |

## Daftar isi

[Fitur](#fitur) · [Aturan bisnis](#aturan-bisnis) · [Arsitektur](#arsitektur) · [Instalasi](#instalasi) · [Menjalankan](#menjalankan) · [Alur demo](#alur-demo) · [API](#api) · [Pengujian](#pengujian) · [Masalah umum](#masalah-umum) · [Batasan](#batasan)

## Latar belakang

Pengalihan keanggotaan gym berjangka umumnya harus diurus manual di klub dan rawan sengketa bila dilakukan secara informal. GYMCHAIN memindahkan hak keanggotaan dan pembayaran dalam **satu transaksi**, sehingga keduanya terjadi bersamaan atau tidak sama sekali.

## Fitur

- Registrasi, login, dan pengaitan wallet MetaMask lewat tanda tangan digital
- Beli membership (365 hari) dan perpanjang (+365 hari)
- Marketplace resale, dengan syarat sisa masa aktif minimal 30 hari
- Satu wallet hanya boleh memiliki satu membership aktif
- Dashboard admin: ringkasan, royalti, ubah harga, verifikasi akses, dan sinkronisasi ulang

## Aturan bisnis

| Aturan | Ketentuan |
|---|---|
| Masa aktif | 365 hari; perpanjangan menambah 365 hari (dihitung dari waktu transaksi bila sudah kedaluwarsa) |
| Kepemilikan | Satu akun satu wallet, satu wallet satu membership aktif |
| Pembayaran | Harus tepat sama dengan harga |
| Resale | Sisa masa aktif minimal 30 hari, dicek saat listing dan saat pembelian |
| Pembagian | 70% penjual, 30% gym |
| Tanggal kedaluwarsa | Tidak berubah saat NFT berpindah |
| Transfer | NFT hanya bisa berpindah lewat marketplace |
| NFT kedaluwarsa | Tetap tersimpan sebagai arsip, tanpa hak akses |

## Teknologi

| Bagian | Teknologi |
|---|---|
| Smart contract | Solidity 0.8.28, OpenZeppelin, Hardhat 3 |
| Backend | Node.js, Express 5, PostgreSQL |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, ethers.js 6 |
| Wallet | MetaMask |

## Cara kerja

1. Frontend mengirim transaksi langsung ke smart contract lewat MetaMask.
2. Frontend mengirim hash transaksi ke backend.
3. Backend memverifikasinya di blockchain, lalu menyimpan salinannya ke PostgreSQL.

Smart contract adalah sumber kebenaran untuk kepemilikan, masa aktif, dan harga.

## Arsitektur

![Arsitektur tiga lapis](docs/diagram/arsitektur.png)

### Use case

![Use case](docs/diagram/use-case.png)

### ERD

![ERD](docs/diagram/erd.png)

## Fungsi smart contract

| Fungsi | Pemanggil | Kegunaan |
|---|---|---|
| `buyMembership` | Anggota | Membeli membership baru |
| `renewMembership` | Anggota | Memperpanjang membership |
| `createListing` / `cancelListing` | Pemilik NFT | Membuat atau membatalkan listing |
| `buyListing` | Pembeli | Membeli membership dari anggota lain |
| `setMembershipPrice` | Gym | Mengubah harga |
| `hasActiveMembership`, `getMembershipInfo` | Siapa saja | Memeriksa status (tanpa gas) |

## Struktur folder

```
blockchain/    smart contract, skrip, dan tes
backend/       API Express, skema database, dan tes
frontend/      aplikasi Next.js
shared/        contract.json (dibuat otomatis oleh npm run deploy)
docs/          tangkapan layar
```

## Instalasi

Prasyarat: Node.js 22+, PostgreSQL 13+, dan ekstensi MetaMask.

### 1. Database

Jalankan di `psql` sebagai superuser:

```sql
CREATE USER gymchain WITH PASSWORD 'gymchain123';
CREATE DATABASE gymchain OWNER gymchain;
```

### 2. Dependency dan konfigurasi

```bash
cd blockchain && npm install
cd ../backend && npm install
cp .env.example .env        # Windows: copy .env.example .env
cd ../frontend && npm install
```

Ganti `JWT_SECRET` di `backend/.env` dengan teks acak milikmu.

## Menjalankan

Gunakan terminal terpisah dan mulai dari folder utama proyek.

```bash
# Terminal 1: blockchain lokal
cd blockchain
npm run node

# Terminal 2: deploy kontrak, isi database, jalankan backend
cd blockchain
npm run deploy
cd ../backend
npm run db:reset
npm start

# Terminal 3: frontend
cd frontend
npm run dev
```

Buka http://localhost:3000.

Setiap kali node Hardhat di-restart, data blockchain hilang. Ulangi `npm run deploy` dan `npm run db:reset`.

## MetaMask

Tambahkan jaringan secara manual:

| Kolom | Nilai |
|---|---|
| Nama | Hardhat Local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Simbol | ETH |

Impor private key akun #0 sampai #3 yang tampil di Terminal 1. Kunci ini bersifat publik, jadi **hanya untuk jaringan lokal**.

| Akun Hardhat | Login aplikasi | Password |
|---|---|---|
| #0 (gym) | `admin@gymchain.test` | `Admin1234!` |
| #1 | `demo1@gymchain.test` | `Demo1234!` |
| #2 | `demo2@gymchain.test` | `Demo1234!` |
| #3 | `demo3@gymchain.test` | `Demo1234!` |

Jika transaksi error *nonce* setelah node di-restart, hapus data aktivitas di pengaturan lanjutan MetaMask.

## Skrip bantu

Jalankan di folder `blockchain` saat node aktif.

| Perintah | Fungsi |
|---|---|
| `npm run time` | Memajukan waktu blockchain (atur jumlah hari dengan variabel `DAYS`) |
| `npm run balances` | Menampilkan saldo dan status akun demo |
| `npm run inspect` | Menampilkan NFT dan riwayat resale |

## Alur demo

1. Login `demo1`, hubungkan wallet akun #1, lalu beli membership.
2. Buat listing di Marketplace.
3. Login `demo2` dengan wallet akun #2, lalu beli listing tersebut.
4. Jalankan `npm run balances` untuk melihat pembagian 70:30.
5. Login admin untuk melihat royalti dan memverifikasi akses.

## API

| Metode dan alamat | Akses | Fungsi |
|---|---|---|
| `POST /api/auth/register`, `/login`, `/logout` | Publik | Akun |
| `GET /api/auth/me` | Login | Data akun |
| `POST /api/wallet/nonce`, `/verify` | Login | Pengaitan wallet |
| `GET /api/plan`, `/membership/me`, `/transactions/me` | Login | Harga, status, riwayat |
| `POST /api/transactions/sync` | Login | Mencatat transaksi dari hash |
| `GET /api/marketplace/listings` | Login | Daftar listing |
| `GET /api/admin/dashboard`, `/verify-access` | Admin | Ringkasan dan verifikasi |
| `POST /api/admin/resync` | Admin | Membangun ulang indeks |
| `GET /api/contract`, `/metadata/:tokenId`, `/health` | Publik | Info kontrak, metadata, cek server |

## Keamanan

- `ReentrancyGuard` pada fungsi yang mengirim ETH
- Password disimpan sebagai hash bcrypt; sesi JWT di cookie httpOnly
- Kepemilikan wallet dibuktikan lewat tanda tangan dengan nonce sekali pakai
- Backend tidak mempercayai data frontend, hanya hash transaksi yang diverifikasi ulang di blockchain

## Pengujian

Total **98 tes otomatis**. Antarmuka diperiksa secara manual dengan MetaMask.

**Kontrak (50 tes):**

```bash
cd blockchain
npm test
```

**Backend (48 tes):** butuh PostgreSQL dan node Hardhat yang baru dinyalakan serta sudah di-deploy. Tes ini mengosongkan database.

```bash
cd backend
npm test
```

## Masalah umum

| Gejala | Solusi |
|---|---|
| `shared/contract.json tidak ditemukan` | Jalankan `npm run deploy` di folder `blockchain` |
| Error nonce di MetaMask | Hapus data aktivitas di pengaturan lanjutan MetaMask |
| Data tidak cocok setelah node di-restart | Ulangi `npm run deploy` dan `npm run db:reset` |
| Tes backend gagal | Nyalakan ulang node, deploy lagi, lalu jalankan tes |

## Tampilan

### Dashboard anggota

![Dashboard anggota](docs/screenshots/dashboard.png)

### Beli membership

![Beli membership](docs/screenshots/buy.png)

### Membership saya

![Membership saya](docs/screenshots/my-membership.png)

### Marketplace

![Marketplace](docs/screenshots/marketplace.png)

### Dashboard admin

![Dashboard admin](docs/screenshots/admin.png)

## Batasan

- Hanya untuk jaringan lokal dengan ETH simulasi
- Satu gym dan satu paket tahunan
- Metadata NFT dilayani backend, bukan IPFS
- Belum ada rate limiting login dan verifikasi email
