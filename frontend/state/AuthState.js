// Menyimpan siapa yang sedang login. Dipakai semua halaman lewat useAuth().
import { useRouter } from "next/router";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { backendApi } from "../services/backendApi";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Membaca sesi dari backend (cookie login dikirim otomatis)
  const refresh = useCallback(async () => {
    try {
      const { user: current } = await backendApi.getCurrentUser();
      setUser(current);
      return current;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (email, password) => {
    const { user: loggedIn } = await backendApi.login(email, password);
    setUser(loggedIn);
    return loggedIn;
  };

  const logout = async () => {
    await backendApi.logout().catch(() => {});
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, refresh, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/**
 * Proteksi halaman (seperti middleware "auth" di Laravel). Dipanggil di awal setiap halaman yang butuh login.
 *   useRequireLogin()          -> halaman member (admin dialihkan ke /admin)
 *   useRequireLogin("admin")   -> halaman admin  (member dialihkan ke /dashboard)
 */
export function useRequireLogin(role = "member") {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (role === "admin" && user.role !== "admin") router.replace("/dashboard");
    else if (role === "member" && user.role === "admin") router.replace("/admin");
  }, [loading, user, role, router]);

  const allowed = Boolean(user) && (role === "admin" ? user.role === "admin" : user.role !== "admin");
  return { user, ready: !loading && allowed };
}
