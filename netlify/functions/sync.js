import { getStore } from "@netlify/blobs";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type,x-master-key,x-unit-key"
};

const now = () => Date.now();

function isMaster(req) {
  const configured = process.env.MASTER_SYNC_KEY || "";
  if (!configured) return false;
  const headerKey = req.headers.get("x-master-key") || "";
  return headerKey === configured;
}

function parseUnitKeys(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    const text = String(raw).trim();
    if (!text.startsWith("{") || !text.endsWith("}")) return {};
    const body = text.slice(1, -1).trim();
    if (!body) return {};
    const map = {};
    for (const piece of body.split(",")) {
      const idx = piece.indexOf(":");
      if (idx <= 0) continue;
      const key = piece.slice(0, idx).trim().replace(/^"|"$/g, "");
      const val = piece.slice(idx + 1).trim().replace(/^"|"$/g, "");
      if (key && val) map[key] = val;
    }
    return map;
  }
}

function unitAllowed(req, unit, master) {
  if (master) return true;
  const map = parseUnitKeys(process.env.UNIT_KEYS_JSON || "");
  const expected = String(map?.[unit] || "").trim();
  const provided = String(req.headers.get("x-unit-key") || "").trim();
  return !!expected && expected === provided;
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "method_not_allowed" }), {
      status: 405, headers: { "content-type": "application/json", ...cors }
    });
  }

  try {
    const body = await req.json();
    const unit = String(body?.unit || "").trim().toUpperCase();
    const deviceId = String(body?.deviceId || "").trim();
    const lastSync = Number(body?.lastSync || 0);
    // ...restante do código...
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: "sync_failed", details: String(error?.message || error) }), {
      status: 500,
      headers: { "content-type": "application/json", ...cors }
    });
  }
};
import { getStore } from "./_store.js";
import { readSession } from "./_auth.js";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type,authorization,x-session-token,x-master-key"
};

const now = () => Date.now();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...cors }
  });
}

function isMasterByKey(req) {
  const configured = process.env.MASTER_SYNC_KEY || "";
  if (!configured) return false;
  return (req.headers.get("x-master-key") || "") === configured;
}

function hasPerm(perms, perm) {
  return Array.isArray(perms) && perms.includes(perm);
}

// Normaliza o código da unidade para UPPERCASE sem acentos — fix bug PEP
function normalizeUnit(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/_/g, "-");
}

async function processEvent(store, event, unit, role, permissions) {
  const entity = String(event?.entity || "").toLowerCase();
  const op = String(event?.op || "upsert").toLowerCase();
  const payload = event?.payload || {};
  const id = String(event?.id || "").trim();
  const ts = Number(event?.ts || now());
  if (!id) return { accepted: false, reason: "event_without_id" };

  if (
    (role === "MASTER" || role === "ANALISTA") &&
    ["reader", "book", "review", "loan"].includes(entity) &&
    ["upsert", "delete", "return"].includes(op)
  ) {
    return { accepted: false, reason: "master_read_only_monitoring" };
  }

  if (role === "COMUM") {
    if (entity === "book" && op === "upsert" && !hasPerm(permissions, "BOOK_UPSERT")) {
      return { accepted: false, reason: "common_user_forbidden_book_upsert" };
    }
    if (entity === "loan" && op === "upsert" && !hasPerm(permissions, "LOAN_UPSERT")) {
      return { accepted: false, reason: "common_user_forbidden_loan_upsert" };
    }
    if (entity === "loan" && op === "return" && !hasPerm(permissions, "LOAN_RETURN")) {
      return { accepted: false, reason: "common_user_forbidden_loan_return" };
    }
    const allowedByEntity =
      (entity === "book" && op === "upsert") ||
      (entity === "loan" && (op === "upsert" || op === "return"));
    if (!allowedByEntity) return { accepted: false, reason: "common_user_forbidden_entity" };
  }

  if (entity === "reader" && op === "upsert") {
    const readerId = String(payload?.id || "").trim();
    if (!readerId) return { accepted: false, reason: "reader_without_id" };
    await store.setJSON(`state/${unit}/readers/${readerId}.json`, payload);
  }

  if (entity === "book" && op === "upsert") {
    const bookId = String(payload?.id || "").trim();
    if (!bookId) return { accepted: false, reason: "book_without_id" };
    await store.setJSON(`state/${unit}/books/${bookId}.json`, payload);
  }
  if (entity === "book" && op === "delete") {
    const bookId = String(payload?.id || "").trim();
    if (!bookId) return { accepted: false, reason: "book_delete_without_id" };
    await store.delete(`state/${unit}/books/${bookId}.json`);
  }

  if (entity === "review" && op === "upsert") {
    const reviewId = String(payload?.id || "").trim();
    if (!reviewId) return { accepted: false, reason: "review_without_id" };
    await store.setJSON(`state/${unit}/reviews/${reviewId}.json`, payload);
  }
  if (entity === "review" && op === "delete") {
    const reviewId = String(payload?.id || "").trim();
    if (!reviewId) return { accepted: false, reason: "review_delete_without_id" };
    await store.delete(`state/${unit}/reviews/${reviewId}.json`);
  }

  if (entity === "loan" && op === "upsert") {
    const loanId = String(payload?.id || "").trim();
    const readerId = String(payload?.reader_id || "").trim();
    if (!loanId || !readerId) return { accepted: false, reason: "loan_without_ids" };

    const activeKey = `state/${unit}/active-loan-by-reader/${readerId}.json`;
    const activeLoanId = await store.get(activeKey, { type: "json" });
    if (activeLoanId && activeLoanId.loanId) {
      return { accepted: false, reason: "reader_already_has_active_loan" };
    }

    const dueAt = Number(payload?.due_at || 0);
    const safeDueAt = dueAt > now() ? dueAt : now() + 1000 * 60 * 60 * 24 * 30;
    const prepared = { ...payload, due_at: safeDueAt, returned_at: null, unit };
    await store.setJSON(`state/${unit}/loans/${loanId}.json`, prepared);
    await store.setJSON(activeKey, { loanId });
  }

  if (entity === "loan" && op === "return") {
    const loanId = String(payload?.loan_id || "").trim();
    if (!loanId) return { accepted: false, reason: "return_without_loan_id" };
    const key = `state/${unit}/loans/${loanId}.json`;
    const loan = await store.get(key, { type: "json" });
    if (!loan) return { accepted: false, reason: "loan_not_found" };
    loan.returned_at = Number(payload?.returned_at || now());
    await store.setJSON(key, loan);
    const readerId = String(loan.reader_id || "");
    if (readerId) {
      await store.delete(`state/${unit}/active-loan-by-reader/${readerId}.json`);
    }
  }

  if (entity === "audit" && op === "upsert") {
    const auditId = String(payload?.id || "").trim();
    if (!auditId) return { accepted: false, reason: "audit_without_id" };
    await store.setJSON(`state/${unit}/audit/${auditId}.json`, payload);
  }

  if (op === "delete" && role === "COMUM") {
    return { accepted: false, reason: "delete_forbidden_for_common" };
  }

  if (entity === "reader" && op === "delete") {
    const readerId = String(payload?.id || "").trim();
    if (!readerId) return { accepted: false, reason: "reader_delete_without_id" };
    await store.delete(`state/${unit}/readers/${readerId}.json`);
  }

  const eventKey = `events/${unit}/${ts}_${id}.json`;
  await store.setJSON(eventKey, { ...event, unit, sourceRole: role || "UNIT", ts });
  return { accepted: true };
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  try {
    const session = await readSession(req);
    const body = await req.json();

    // ✅ FIX: normalizar unit ANTES de qualquer operação
    const unitRaw = String(body?.unit || "").trim();
    const unit = normalizeUnit(unitRaw);

    const deviceId = String(body?.deviceId || "").trim();
    const lastSync = Number(body?.lastSync || 0);
    const events = Array.isArray(body?.events) ? body.events : [];

    if (!unit || !deviceId) return json({ ok: false, error: "unit_and_device_required" }, 400);

    const masterByKey = isMasterByKey(req);
    const role = session?.role || (masterByKey ? "MASTER" : "UNIT");

    // ✅ FIX: comparar units normalizados
    if (session?.role === "DIRETOR" && normalizeUnit(session.unit) !== unit) {
      return json({ ok: false, error: "director_unit_mismatch" }, 403);
    }
    if (session?.role === "COMUM" && normalizeUnit(session.unit) !== unit) {
      return json({ ok: false, error: "common_user_unit_mismatch" }, 403);
    }

    const store = getStore("fenix-sync-store");
    const accepted = [];
    const rejected = [];

    for (const raw of events) {
      const result = await processEvent(store, raw, unit, role, session?.permissions || []);
      if (result.accepted) accepted.push(raw?.id);
      else rejected.push({ id: raw?.id || null, reason: result.reason });
    }

    await store.setJSON(`devices/${unit}/${deviceId}.json`, {
      unit,
      deviceId,
      lastSeenAt: now(),
      role
    });

    const list = await store.list({ prefix: `events/${unit}/` });
    const remote = [];
    for (const item of list.blobs) {
      const tsPart = Number(item.key.split("/").pop()?.split("_")[0] || 0);
      if (tsPart <= lastSync) continue;
      const event = await store.get(item.key, { type: "json" });
      if (event) remote.push(event);
    }
    remote.sort((a, b) => Number(a.ts) - Number(b.ts));

    return json({
      ok: true,
      accepted,
      rejected,
      events: remote,
      serverTime: now(),
      role,
      unit // retorna unit normalizado ao cliente
    });
  } catch (error) {
    return json({ ok: false, error: "sync_failed", details: String(error?.message || error) }, 500);
  }
};
