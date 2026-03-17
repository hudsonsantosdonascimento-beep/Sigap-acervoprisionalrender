import { getStore } from "@netlify/blobs";

function unauthorized() {
  return new Response(JSON.stringify({ ok: false, error: "unauthorized_master" }), {
    status: 401,
    headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
  });
}

function isMaster(req) {
  const configured = process.env.MASTER_SYNC_KEY || "";
  if (!configured) return false;
  const headerKey = req.headers.get("x-master-key") || "";
  return headerKey === configured;
}

export default async (req) => {
  if (!isMaster(req)) {
    return unauthorized();
  }

  const url = new URL(req.url);
  const unitFilter = (url.searchParams.get("unit") || "").trim();
  const since = Number(url.searchParams.get("since") || 0);

  try {
    const store = getStore("fenix-sync-store");
    const prefix = unitFilter ? `events/${unitFilter}/` : "events/";
    const list = await store.list({ prefix });

    const events = [];
    for (const blob of list.blobs) {
      const tsPart = Number(blob.key.split("/").pop()?.split("_")[0] || 0);
      if (tsPart <= since) continue;
      const event = await store.get(blob.key, { type: "json" });
      if (event) events.push(event);
    }

    events.sort((a, b) => Number(a.ts) - Number(a.ts));

    const byUnit = {};
    for (const ev of events) {
      byUnit[ev.unit] = (byUnit[ev.unit] || 0) + 1;
    }

    return new Response(JSON.stringify({
      ok: true,
      totalEvents: events.length,
      byUnit,
      serverTime: Date.now(),
      events
    }), {
      status: 200,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: "master_fetch_failed", details: String(error?.message || error) }), {
      status: 500,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }
};
import { getStore } from "./_store.js";

function unauthorized() {
  return new Response(JSON.stringify({ ok: false, error: "unauthorized_master" }), {
    status: 401,
    headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
  });
}

function isMaster(req) {
  const configured = process.env.MASTER_SYNC_KEY || "";
  if (!configured) return false;
  const headerKey = req.headers.get("x-master-key") || "";
  return headerKey === configured;
}

export default async (req) => {
  if (!isMaster(req)) {
    return unauthorized();
  }

  const url = new URL(req.url);
  const unitFilter = (url.searchParams.get("unit") || "").trim();
  const since = Number(url.searchParams.get("since") || 0);

  try {
    const store = getStore("fenix-sync-store");
    const prefix = unitFilter ? `events/${unitFilter}/` : "events/";
    const list = await store.list({ prefix });

    const events = [];
    for (const blob of list.blobs) {
      const tsPart = Number(blob.key.split("/").pop()?.split("_")[0] || 0);
      if (tsPart <= since) continue;
      const event = await store.get(blob.key, { type: "json" });
      if (event) events.push(event);
    }

    events.sort((a, b) => Number(a.ts) - Number(b.ts));

    const byUnit = {};
    for (const ev of events) {
      byUnit[ev.unit] = (byUnit[ev.unit] || 0) + 1;
    }

    return new Response(JSON.stringify({
      ok: true,
      totalEvents: events.length,
      byUnit,
      serverTime: Date.now(),
      events
    }), {
      status: 200,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: "master_fetch_failed", details: String(error?.message || error) }), {
      status: 500,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }
};

