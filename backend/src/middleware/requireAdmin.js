// Dipasang SETELAH requireLogin. Menolak pengguna yang bukan admin.
import { HttpError } from "../config/errors.js";

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== "admin") throw new HttpError(403, "Hanya admin yang boleh mengakses ini");
  next();
}
