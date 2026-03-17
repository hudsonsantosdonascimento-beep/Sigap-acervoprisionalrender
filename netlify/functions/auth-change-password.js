import { authStore, getUserById, json, options, readSession, sha256 } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const session = await readSession(req);
  if (!session) return json({ ok: false, error: "unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const currentPassword = String(body?.currentPassword || "");
  const newPassword = String(body?.newPassword || "");
  if (!currentPassword || newPassword.length < 8) {
    return json({ ok: false, error: "invalid_password_payload" }, 400);
  }

  const user = await getUserById(session.userId);
  if (!user) return json({ ok: false, error: "user_not_found" }, 404);

  const currentHash = await sha256(currentPassword);
  if (currentHash !== user.passwordHash) return json({ ok: false, error: "invalid_current_password" }, 401);

  user.passwordHash = await sha256(newPassword);
  user.mustChangePassword = false;
  user.updatedAt = Date.now();

  const store = authStore();
  await store.setJSON(`users/${user.id}.json`, user);

  return json({ ok: true });
};
