// SEMUA panggilan dari website ke BACKEND (server Express) ada di file ini.
// Mencari "tombol ini memanggil backend yang mana?" -> cari nama fungsinya di sini.
//
// Analogi Laravel: ini seperti daftar pemanggilan route ke Controller.
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function callBackend(method, path, body) {
  let response;
  try {
    response = await fetch(BACKEND_URL + path, {
      method,
      credentials: "include", // kirim cookie login
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Tidak bisa terhubung ke backend. Pastikan backend berjalan di " + BACKEND_URL);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? "Terjadi kesalahan");
  return data;
}

export const backendApi = {
  // Akun dan login  (backend/src/routes/auth.routes.js)
  register: (form) => callBackend("POST", "/api/auth/register", form),
  login: (email, password) => callBackend("POST", "/api/auth/login", { email, password }),
  logout: () => callBackend("POST", "/api/auth/logout"),
  getCurrentUser: () => callBackend("GET", "/api/auth/me"),

  // Pengaitan wallet  (backend/src/routes/wallet.routes.js)
  requestWalletNonce: (address) => callBackend("POST", "/api/wallet/nonce", { address }),
  verifyWalletSignature: (address, signature) => callBackend("POST", "/api/wallet/verify", { address, signature }),

  // Membership dan riwayat  (backend/src/routes/membership.routes.js)
  getPlan: () => callBackend("GET", "/api/plan"),
  getMyMembership: () => callBackend("GET", "/api/membership/me"),
  getMyTransactions: () => callBackend("GET", "/api/transactions/me"),
  recordTransaction: (txHash) => callBackend("POST", "/api/transactions/sync", { txHash }),

  // Marketplace dan info kontrak
  getListings: () => callBackend("GET", "/api/marketplace/listings"),
  getContractInfo: () => callBackend("GET", "/api/contract"),

  // Admin  (backend/src/routes/admin.routes.js)
  getAdminDashboard: () => callBackend("GET", "/api/admin/dashboard"),
  verifyAccess: (text) => callBackend("GET", "/api/admin/verify-access?query=" + encodeURIComponent(text)),
  rebuildDatabaseFromBlockchain: () => callBackend("POST", "/api/admin/resync"),
};

