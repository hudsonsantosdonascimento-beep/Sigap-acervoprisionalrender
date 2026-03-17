import { authStore, deleteUser, getUserById, json, options, requireRole } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA", "DIRETOR"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId || "").trim();
  if (!userId) return json({ ok: false, error: "user_id_required" }, 400);

  const user = await getUserById(userId);
  if (!user) return json({ ok: false, error: "user_not_found" }, 404);

  if (auth.session.role === "MASTER" || auth.session.role === "ANALISTA") {
    if (user.role !== "DIRETOR") return json({ ok: false, error: "master_can_delete_only_director" }, 403);
  }

  if (auth.session.role === "DIRETOR") {
    if (user.role !== "COMUM" || user.unit !== auth.session.unit) {
      return json({ ok: false, error: "director_can_delete_only_own_common" }, 403);
    }
  }

  await deleteUser(user);
  const store = authStore();
  if (user.role === "DIRETOR") await store.delete(`directors/${user.unit}/${user.id}.json`);
  if (user.role === "COMUM") await store.delete(`common-users/${user.unit}/${user.id}.json`);

  return json({ ok: true, deletedId: userId });
};
