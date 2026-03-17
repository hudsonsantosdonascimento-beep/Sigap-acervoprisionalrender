import { authStore, json, options } from "./_auth.js";

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

  const store = authStore();
  const marker = await store.get("index/master.json", { type: "json" });
  const analyst = await store.get("index/analyst.json", { type: "json" });
  return json({ ok: true, hasMaster: !!marker?.userId, hasAnalyst: !!analyst?.userId, serverTime: Date.now() });
};
