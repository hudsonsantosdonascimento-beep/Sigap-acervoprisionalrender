import { authStore, digits, json, normalizeLogin, options, putUser, sha256 } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const store = authStore();
  const marker = await store.get("index/master.json", { type: "json" });
  if (marker?.userId) return json({ ok: false, error: "master_already_exists" }, 409);

  const body = await req.json().catch(() => ({}));
  const fullName = String(body?.fullName || "").trim();
  const matricula = String(body?.matricula || "").trim();
  const cpf = digits(body?.cpf || "");
  const email = normalizeLogin(body?.email || "");
  const loginMode = body?.loginMode === "matricula" ? "matricula" : "cpf";
  const password = String(body?.password || "").trim();

  if (!fullName || !matricula || cpf.length !== 11 || !email || password.length < 8) {
    return json({ ok: false, error: "invalid_master_payload" }, 400);
  }

  const master = {
    id: crypto.randomUUID(),
    role: "MASTER",
    fullName,
    matricula,
    cpf,
    email,
    loginMode,
    passwordHash: await sha256(password),
    unit: "MASTER",
    createdAt: Date.now(),
    active: true
  };

  await putUser(master);
  await store.setJSON("index/master.json", { userId: master.id });

  return json({ ok: true, masterId: master.id });
};
