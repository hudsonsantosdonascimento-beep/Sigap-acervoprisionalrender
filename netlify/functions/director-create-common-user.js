import { authStore, json, listUsersByRoleAndUnit, options, putUser, requireRole, sha256 } from "./_auth.js";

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

  const auth = await requireRole(req, ["DIRETOR"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const unit = auth.session.unit;
  const existing = await listUsersByRoleAndUnit("COMUM", unit);
  if (existing.length >= 2) {
    return json({ ok: false, error: "common_user_limit_reached", limit: 2 }, 409);
  }

  const body = await req.json().catch(() => ({}));
  const fullName = String(body?.fullName || "").trim();
  const matricula = String(body?.matricula || "").trim();
  const cpf = String(body?.cpf || "").replace(/\D+/g, "");
  const email = String(body?.email || "").trim().toLowerCase();
  const tempPassword = String(body?.tempPassword || cpf);
  const rawPerms = Array.isArray(body?.permissions) ? body.permissions : [];
  const allowedPerms = ["QUICK_SEARCH", "OVERDUE_VIEW", "BOOK_UPSERT", "LOAN_UPSERT", "LOAN_RETURN"];
  const permissions = [...new Set(rawPerms.map((p) => String(p || "").trim().toUpperCase()))].filter((p) =>
    allowedPerms.includes(p)
  );

  if (!fullName || !matricula || cpf.length !== 11 || !email) {
    return json({ ok: false, error: "invalid_common_payload" }, 400);
  }
  if (!permissions.length) {
    return json({ ok: false, error: "permissions_required" }, 400);
  }

  const user = {
    id: crypto.randomUUID(),
    role: "COMUM",
    fullName,
    matricula,
    cpf,
    email,
    loginMode: "email",
    passwordHash: await sha256(tempPassword),
    unit,
    active: true,
    createdAt: Date.now(),
    mustChangePassword: true,
    permissions
  };

  await putUser(user);
  const store = authStore();
  await store.setJSON(`common-users/${unit}/${user.id}.json`, {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    unit,
    createdAt: user.createdAt
  });

  return json({
    ok: true,
    commonUser: { id: user.id, fullName: user.fullName, email: user.email, unit, permissions, matricula, cpf },
    tempPassword,
    remainingSlots: Math.max(0, 2 - (existing.length + 1))
  });
};
