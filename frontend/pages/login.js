// Login untuk member dan admin (peran ditentukan backend dari database).
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import AuthLayout from "../components/AuthLayout";
import Notice from "../components/Notice";
import { useAuth } from "../state/AuthState";

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await login(email, password);
      router.push(user.role === "admin" ? "/admin" : "/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Login" subtitle="Masuk untuk mengelola membership Anda.">
      <form onSubmit={submit} className="space-y-5">
        {router.query.registered && <Notice type="success">Akun berhasil dibuat. Silakan login.</Notice>}
        <Notice type="error">{error}</Notice>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="field" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input id="password" type={showPassword ? "text" : "password"} className="field pr-12" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Lihat sandi" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy">
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button className="btn-primary w-full !py-3.5 text-base" disabled={busy}>{busy ? "Memproses…" : "Login"}</button>
        <p className="text-center text-sm text-muted">Belum punya akun? <Link href="/register" className="font-bold text-brand">Daftar</Link></p>
      </form>
    </AuthLayout>
  );
}
