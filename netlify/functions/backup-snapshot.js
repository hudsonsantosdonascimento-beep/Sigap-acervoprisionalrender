import { getStore } from "./_store.js";
import { json, options, readSession } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const session = await readSession(req);
  if (!session) return json({ ok: false, error: "unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const snapshot = body?.snapshot || {};
  const unit = String(body?.unit || session.unit || "MASTER");

  const cloud = getStore("fenix-backup-store");
  const key = `backup/${unit}/${Date.now()}_${crypto.randomUUID()}.json`;
  await cloud.setJSON(key, {
    unit,
    role: session.role,
    userId: session.userId,
    createdAt: Date.now(),
    snapshot
  });

  return json({ ok: true, backupKey: key });
};

