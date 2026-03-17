import { json, options, readSession, extractToken, revokeSession } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const token = extractToken(req);
    const session = await readSession(req);
    if (token) await revokeSession(token, session?.userId);
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: "logout_failed", details: String(error?.message || error) }, 500);
  }
};
