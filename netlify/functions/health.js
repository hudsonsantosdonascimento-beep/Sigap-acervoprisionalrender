import { getStore } from "@netlify/blobs";

export default async () => {
  try {
    const store = getStore("fenix-sync-store");
    const list = await store.list({ prefix: "events/" });
    return new Response(JSON.stringify({ ok: true, status: "up", totalEventFiles: list.blobs.length }), {
      status: 200,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, status: "down", error: String(error?.message || error) }), {
      status: 500,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }
};
import { getStore, getStorageDiagnostics } from "./_store.js";
import { isNeonAvailable, getSql } from "./_db.js";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type,authorization,x-session-token"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...cors }
  });
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const diag = getStorageDiagnostics();
    let dbPing = "not_tested";
    let dbError = null;

    if (isNeonAvailable()) {
      try {
        const sql = getSql();
        await sql`SELECT 1 AS ping`;
        dbPing = "connected";
      } catch (e) {
        dbPing = "error";
        dbError = String(e?.message || e);
      }
    }

    return json({
      ok: true,
      status: "healthy",
      backend: diag.backend,
      db: dbPing,
      dbError,
      buildTime: new Date().toISOString(),
      ...diag
    });
  } catch (error) {
    return json({ ok: false, error: "health_failed", details: String(error?.message || error) }, 500);
  }
};
