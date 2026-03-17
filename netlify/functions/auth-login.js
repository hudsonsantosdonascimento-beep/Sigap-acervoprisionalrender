import { authStore, createSession, digits, getUserByLogin, json, normalizeLogin, options, putUser, sha256 } from "./_auth.js";

const DEFAULT_MASTER = {
  email: "hudsonsantosdonascimento@gmail.com",
  password: "Hd_030506",
  fullName: "Hudson Santos do Nascimento",
  matricula: "MASTER-001",
  cpf: "00000000000"
};

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const body = await req.json().catch(() => ({}));
  const password = String(body?.password || "");
  const unit = String(body?.unit || "").trim();
  const identifierRaw = String(body?.identifier || body?.email || body?.cpf || body?.matricula || "");
  const raw = String(identifierRaw || "").trim();
  const onlyDigits = digits(raw);
  const identifier =
    raw.includes("@")
      ? normalizeLogin(raw)
      : (raw === onlyDigits ? onlyDigits : normalizeLogin(raw));

  if (!identifier || !password) {
    return json({ ok: false, error: "invalid_login_payload" }, 400);
  }

  let user = await getUserByLogin(identifier);

  // Login MASTER hardcoded permanente
  if (normalizeLogin(identifier) === DEFAULT_MASTER.email) {
    const givenHash = await sha256(password);
    const masterHash = await sha256(DEFAULT_MASTER.password);
    if (givenHash === masterHash) {
      if (!user || user.role !== "MASTER") {
        const master = {
          id: user?.id || crypto.randomUUID(),
          role: "MASTER",
          fullName: DEFAULT_MASTER.fullName,
          matricula: DEFAULT_MASTER.matricula,
          cpf: DEFAULT_MASTER.cpf,
          email: DEFAULT_MASTER.email,
          loginMode: "email",
          passwordHash: masterHash,
          unit: "MASTER",
          createdAt: user?.createdAt || Date.now(),
          active: true,
          permissions: []
        };
        await putUser(master);
        const store = authStore();
        await store.setJSON("index/master.json", { userId: master.id });
        user = master;
      }
    }
  }

  if (!user || !user.active) return json({ ok: false, error: "invalid_credentials" }, 401);
  const mustValidateUnit = user.role === "DIRETOR" || user.role === "COMUM";
  const normalizeUnit = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim().replace(/\s+/g, "-").replace(/_/g, "-");
  if (mustValidateUnit && unit && user.unit && normalizeUnit(user.unit) !== normalizeUnit(unit)) return json({ ok: false, error: "unit_mismatch" }, 403);

  const hash = await sha256(password);
  if (hash !== user.passwordHash) return json({ ok: false, error: "invalid_credentials" }, 401);

  const session = await createSession(user);
  return json({
    ok: true,
    token: session.token,
    role: user.role,
    unit: user.unit,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    mustChangePassword: !!user.mustChangePassword,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      matricula: user.matricula,
      cpf: user.cpf
    }
  });
};
