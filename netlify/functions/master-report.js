import { getStore } from "@netlify/blobs";

function isMaster(req) {
  const configured = process.env.MASTER_SYNC_KEY || "";
  if (!configured) return false;
  const headerKey = req.headers.get("x-master-key") || "";
  return headerKey === configured;
}

export default async (req) => {
  if (!isMaster(req)) {
    return new Response(JSON.stringify({ ok: false, error: "unauthorized_master" }), {
      status: 401,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }

  try {
    const since = Number(new URL(req.url).searchParams.get("since") || 0);
    const store = getStore("fenix-sync-store");
    const list = await store.list({ prefix: "events/" });

    const byUnit = {};
    const totals = { movements: 0, books: 0, readers: 0, loans: 0, resenhas: 0 };

    for (const blob of list.blobs) {
      const tsPart = Number(blob.key.split("/").pop()?.split("_")[0] || 0);
      if (tsPart <= since) continue;
      const event = await store.get(blob.key, { type: "json" });
      if (!event) continue;

      const u = String(event.unit || '').toUpperCase();
      if (!byUnit[u]) byUnit[u] = { movements: 0, books: 0, readers: 0, loans: 0, resenhas: 0 };
      byUnit[u].movements += 1;
      totals.movements += 1;

      if (event.op === "upsert") {
        if (event.entity === "book") { byUnit[u].books += 1; totals.books += 1; }
        if (event.entity === "reader") { byUnit[u].readers += 1; totals.readers += 1; }
        if (event.entity === "loan") { byUnit[u].loans += 1; totals.loans += 1; }
        if (event.entity === "resenha") { byUnit[u].resenhas += 1; totals.resenhas += 1; }
      }
    }

    return new Response(JSON.stringify({ ok: true, generatedAt: Date.now(), totals, byUnit }), {
      status: 200,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: "master_report_failed", details: String(error?.message || error) }), {
      status: 500,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }
};