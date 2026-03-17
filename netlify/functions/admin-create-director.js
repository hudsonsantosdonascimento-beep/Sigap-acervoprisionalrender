import { authStore, json, options, putUser, requireRole, sha256 } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const body = await req.json().catch(() => ({}));
  const fullName = String(body?.fullName || "").trim();
  const matricula = String(body?.matricula || "").trim();
  const cpf = String(body?.cpf || "").replace(/\D+/g, "");
  const emailRaw = String(body?.email || "").trim().toLowerCase();
  const unit = String(body?.unit || "").trim();
  const password = String(body?.password || "");

  if (!fullName || !matricula || cpf.length !== 11 || !unit || password.length < 8) {
    return json({ ok: false, error: "invalid_director_payload" }, 400);
  }

  const safeMat = matricula.replace(/[^a-zA-Z0-9_.-]/g, "");
  const email = emailRaw || `diretor.${safeMat || cpf}.${unit.toLowerCase()}@fenix.local`;

  const user = {
    id: crypto.randomUUID(),
    role: "DIRETOR",
    fullName,
    matricula,
    cpf,
    email,
    loginMode: "cpf_or_matricula",
    passwordHash: await sha256(password),
    unit,
    active: true,
    createdAt: Date.now(),
    mustChangePassword: false
  };

  await putUser(user);

  const store = authStore();
  await store.setJSON(`directors/${unit}/${user.id}.json`, {
    id: user.id,
    fullName,
    email,
    unit,
    matricula,
    cpf,
    createdAt: user.createdAt
  });

  return json({ ok: true, director: { id: user.id, fullName, email, unit, matricula, cpf } });
};
