import { getStore } from "./_store.js";

export const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type,authorization,x-session-token,x-master-key,cache-control,pragma"
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...cors }
  });
}

export function options(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  return null;
}

export const authStore = () => getStore("fenix-auth-store");

export async function sha256(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  const buffer = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeLogin(value) {
  return String(value || "").trim().toLowerCase();
}

export function digits(value) {
  return String(value || "").replace(/\D+/g, "");
}

export function randomToken() {
  return crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
}

export async function putUser(user) {
  const store = authStore();
  await store.setJSON(`users/${user.id}.json`, user);
  await store.setJSON(`index/login/${normalizeLogin(user.email)}.json`, { userId: user.id });
  await store.setJSON(`index/login/${digits(user.cpf)}.json`, { userId: user.id });
  await store.setJSON(`index/login/${normalizeLogin(user.matricula)}.json`, { userId: user.id });
}

export async function getUserByLogin(loginId) {
  const store = authStore();
  const key = normalizeLogin(loginId);
  const asDigits = digits(loginId);
  const byKey = await store.get(`index/login/${key}.json`, { type: "json" });
  const byDigits = asDigits ? await store.get(`index/login/${asDigits}.json`, { type: "json" }) : null;
  const index = byKey || byDigits;
  if (!index?.userId) return null;
  return store.get(`users/${index.userId}.json`, { type: "json" });
}

export async function getUserById(userId) {
  const store = authStore();
  return store.get(`users/${userId}.json`, { type: "json" });
}

export async function createSession(user) {
  const store = authStore();
  const activeKey = `active-session/${user.id}.json`;
  const previous = await store.get(activeKey, { type: "json" });
  if (previous?.token) {
    await store.delete(`sessions/${previous.token}.json`);
  }
  const token = randomToken();
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const session = {
    token,
    userId: user.id,
    role: user.role,
    unit: user.unit || null,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    exp
  };
  await store.setJSON(`sessions/${token}.json`, session);
  await store.setJSON(activeKey, { token, exp });
  return session;
}

export function extractToken(req) {
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  return bearer || req.headers.get("x-session-token") || "";
}

export async function revokeSession(token, userId) {
  const store = authStore();
  const cleanToken = String(token || "").trim();
  if (cleanToken) await store.delete(`sessions/${cleanToken}.json`);
  if (userId) {
    const activeKey = `active-session/${userId}.json`;
    const active = await store.get(activeKey, { type: "json" });
    if (!active || active.token === cleanToken) await store.delete(activeKey);
  }
}

export async function readSession(req) {
  const store = authStore();
  const token = extractToken(req);
  if (!token) return null;
  const session = await store.get(`sessions/${token}.json`, { type: "json" });
  if (!session) return null;
  const exp = Number(session.exp || 0);
  if (exp < Date.now()) {
    await revokeSession(token, session.userId);
    return null;
  }
  const active = await store.get(`active-session/${session.userId}.json`, { type: "json" });
  if (active?.token && active.token !== token) return null;
  return session;
}

export async function requireRole(req, allowedRoles) {
  const session = await readSession(req);
  if (!session) return { ok: false, error: "unauthorized" };
  if (!allowedRoles.includes(session.role)) return { ok: false, error: "forbidden" };
  return { ok: true, session, role: session.role, unit: session.unit || null, permissions: session.permissions || [] };
}

export async function deleteUser(user) {
  const store = authStore();
  await store.delete(`active-session/${user.id}.json`);
  await store.delete(`users/${user.id}.json`);
  await store.delete(`index/login/${normalizeLogin(user.email)}.json`);
  await store.delete(`index/login/${digits(user.cpf)}.json`);
  await store.delete(`index/login/${normalizeLogin(user.matricula)}.json`);
}

export async function listUsersByRoleAndUnit(role, unit) {
  const store = authStore();
  const list = await store.list({ prefix: "users/" });
  const users = [];
  for (const blob of list.blobs) {
    const user = await store.get(blob.key, { type: "json" });
    if (!user) continue;
    if (role && user.role !== role) continue;
    if (unit && user.unit !== unit) continue;
    users.push(user);
  }
  return users;
}

