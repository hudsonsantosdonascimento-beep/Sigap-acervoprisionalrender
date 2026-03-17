import { authStore, getUserById, json, normalizeLogin, options, requireRole } from "./_auth.js";

function normEmail(v) { return String(v || "").trim().toLowerCase(); }

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA", "DIRETOR"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId || "").trim();
  const fullName = String(body?.fullName || "").trim();
  const email = normEmail(body?.email || "");
  const permissions = Array.isArray(body?.permissions) ? body.permissions : undefined;
  if (!userId || !fullName || !email) return json({ ok: false, error: "invalid_update_payload" }, 400);

  const user = await getUserById(userId);
  if (!user) return json({ ok: false, error: "user_not_found" }, 404);

  if (auth.session.role === "MASTER" || auth.session.role === "ANALISTA") {
    if (user.role !== "DIRETOR") return json({ ok: false, error: "master_can_update_only_director" }, 403);
  }

  if (auth.session.role === "DIRETOR") {
    if (user.role !== "COMUM" || user.unit !== auth.session.unit) {
      return json({ ok: false, error: "director_can_update_only_own_common" }, 403);
    }
  }

  const oldEmail = normalizeLogin(user.email);
  user.fullName = fullName;
  user.email = email;
  if (user.role === "COMUM" && permissions) {
    const allowedPerms = ["QUICK_SEARCH", "OVERDUE_VIEW", "BOOK_UPSERT", "LOAN_UPSERT", "LOAN_RETURN"];
    user.permissions = [...new Set(permissions.map((p) => String(p || "").toUpperCase()))].filter((p) => allowedPerms.includes(p));
    if (!user.permissions.length) return json({ ok: false, error: "permissions_required" }, 400);
  }
  user.updatedAt = Date.now();

  const store = authStore();
  await store.setJSON(`users/${user.id}.json`, user);
  // Atualizar índice de login se email mudou
  const newEmail = normalizeLogin(email);
  if (oldEmail && oldEmail !== newEmail) {
    await store.delete(`index/login/${oldEmail}.json`);
  }
  if (newEmail) {
    await store.setJSON(`index/login/${newEmail}.json`, { userId: user.id });
  }
  if (user.role === "DIRETOR") await store.setJSON(`directors/${user.unit}/${user.id}.json`, { id: user.id, fullName: user.fullName, email: user.email, unit: user.unit, createdAt: user.createdAt });
  if (user.role === "COMUM") await store.setJSON(`common-users/${user.unit}/${user.id}.json`, { id: user.id, fullName: user.fullName, email: user.email, unit: user.unit, createdAt: user.createdAt });

  return json({ ok: true, user: { id: user.id, fullName: user.fullName, email: user.email, unit: user.unit, permissions: user.permissions || [] } });
};
