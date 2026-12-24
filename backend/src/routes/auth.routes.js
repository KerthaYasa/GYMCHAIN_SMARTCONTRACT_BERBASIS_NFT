// URL autentikasi: /api/auth/register, /login, /logout, /me
import { Router } from "express";
import { env } from "../config/env.js";
import { requireLogin } from "../middleware/requireLogin.js";
import { loginUser, registerUser, toPublicUser } from "../services/authService.js";

const router = Router();

// Opsi cookie login: httpOnly = tidak bisa dibaca JavaScript halaman (lebih aman dari XSS)
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: false, maxAge: 8 * 60 * 60 * 1000, path: "/" };

router.post("/register", async (req, res) => {
  const user = await registerUser(req.body ?? {});
  res.status(201).json({ user });
});

router.post("/login", async (req, res) => {
  const { user, token } = await loginUser(req.body ?? {});
  res.cookie(env.cookieName, token, cookieOptions);
  res.json({ user });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(env.cookieName, { path: "/" });
  res.json({ ok: true });
});

router.get("/me", requireLogin, (req, res) => {
  res.json({ user: toPublicUser(req.user) });
});

export default router;
