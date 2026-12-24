-- Skema database GYMCHAIN (PostgreSQL).
-- Database hanya menyimpan data aplikasi dan SALINAN/INDEKS dari blockchain.
-- Kebenaran tentang pemilik NFT, masa aktif, dan harga ada di smart contract.

DROP TABLE IF EXISTS transactions, listings, memberships, membership_plans, wallet_nonces, wallets, users CASCADE;

-- Akun aplikasi (BR-01)
CREATE TABLE users (
  user_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         varchar(255) NOT NULL UNIQUE,
  name          varchar(100) NOT NULL,
  password_hash text NOT NULL,
  role          varchar(10) NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Wallet terverifikasi. UNIQUE(user_id): satu akun satu wallet (BR-02).
-- UNIQUE(address): satu wallet hanya boleh dipakai satu akun. Alamat disimpan huruf kecil.
CREATE TABLE wallets (
  wallet_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  address     varchar(42) NOT NULL UNIQUE CHECK (address = lower(address)),
  verified_at timestamptz NOT NULL DEFAULT now()
);

-- Nonce sekali pakai untuk pembuktian kepemilikan wallet (BR-03)
CREATE TABLE wallet_nonces (
  nonce_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  nonce      varchar(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  used       boolean NOT NULL DEFAULT false
);

-- Salinan info paket untuk tampilan. Harga yang berlaku ada di smart contract.
CREATE TABLE membership_plans (
  plan_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          varchar(100) NOT NULL,
  duration_days integer NOT NULL,
  price_wei     numeric(78,0) NOT NULL,
  royalty_bps   integer NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Indeks NFT membership (salinan dari blockchain)
CREATE TABLE memberships (
  token_id      bigint PRIMARY KEY,
  owner_address varchar(42) NOT NULL,
  expires_at    timestamptz NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Indeks listing marketplace (salinan dari blockchain)
CREATE TABLE listings (
  listing_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id        bigint NOT NULL,
  seller_address  varchar(42) NOT NULL,
  price_wei       numeric(78,0) NOT NULL,
  status          varchar(10) NOT NULL CHECK (status IN ('active', 'sold', 'cancelled')),
  buyer_address   varchar(42),
  created_tx_hash varchar(66) NOT NULL,
  closed_tx_hash  varchar(66),
  created_at      timestamptz NOT NULL,
  closed_at       timestamptz
);
CREATE INDEX idx_listings_status ON listings(status);

-- Riwayat transaksi on-chain (salinan). tx_hash UNIQUE mencegah pencatatan ganda.
CREATE TABLE transactions (
  transaction_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_hash          varchar(66) NOT NULL UNIQUE,
  type             varchar(15) NOT NULL CHECK (type IN ('BUY','RENEW','LIST','CANCEL','RESALE','PRICE_UPDATE')),
  token_id         bigint,
  from_address     varchar(42) NOT NULL,
  to_address       varchar(42),
  price_wei        numeric(78,0) NOT NULL DEFAULT 0,
  seller_share_wei numeric(78,0) NOT NULL DEFAULT 0,
  gym_share_wei    numeric(78,0) NOT NULL DEFAULT 0,
  block_number     bigint NOT NULL,
  created_at       timestamptz NOT NULL
);
CREATE INDEX idx_transactions_from ON transactions(from_address);
CREATE INDEX idx_transactions_to ON transactions(to_address);
