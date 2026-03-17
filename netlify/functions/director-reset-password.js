import { authStore, getUserById, json, options, requireRole, sha256 } from "./_auth.js";

function generateTempPassword(length = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["DIRETOR", "MASTER", "ANALISTA"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId || "").trim();
  if (!userId) return json({ ok: false, error: "missing_user_id" }, 400);

  const user = await getUserById(userId);
  if (!user) return json({ ok: false, error: "user_not_found" }, 404);

  // DIRETOR so pode resetar usuarios COMUM da sua propria unidade
  if (auth.session.role === "DIRETOR") {
    if (user.role !== "COMUM" || user.unit !== auth.session.unit) {
      return json({ ok: false, error: "forbidden" }, 403);
    }
  }

  const newPassword = String(body?.newPassword || generateTempPassword(8));
  if (newPassword.length < 4) return json({ ok: false, error: "password_too_short" }, 400);

  user.passwordHash = await sha256(newPassword);
  user.mustChangePassword = true;
  user.updatedAt = Date.now();

  const store = authStore();
  await store.setJSON(`users/${user.id}.json`, user);

  return json({ ok: true, tempPassword: newPassword, userId: user.id, fullName: user.fullName });
};
