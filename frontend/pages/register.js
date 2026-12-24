// Registrasi akun (BR-01).
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import AuthLayout from "../components/AuthLayout";
import Notice from "../components/Notice";
import { backendApi } from "../services/backendApi";

export default function Register() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await backendApi.register(form);
      router.push("/login?registered=1");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Buat akun" subtitle="Daftar dulu, wallet MetaMask dihubungkan setelah login.">
      <form onSubmit={submit} className="space-y-5">
        <Notice type="error">{error}</Notice>
        <div>
          <label className="label" htmlFor="name">Nama</label>
          <input id="name" className="field" placeholder="Nama lengkap" value={form.name} onChange={update("name")} required />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="field" placeholder="nama@email.com" value={form.email} onChange={update("email")} required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password (minimal 8 karakter)</label>
          <div className="relative">
            <input id="password" type={showPassword ? "text" : "password"} className="field pr-12" value={form.password} onChange={update("password")} minLength={8} required />
            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Lihat sandi" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy">
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button className="btn-primary w-full !py-3.5 text-base" disabled={busy}>{busy ? "Memproses…" : "Daftar"}</button>
        <p className="text-center text-sm text-muted">Sudah punya akun? <Link href="/login" className="font-bold text-brand">Login</Link></p>
      </form>
    </AuthLayout>
  );
}
