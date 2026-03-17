import { getStore } from "./_store.js";
import { json, options, requireRole } from "./_auth.js";

const MAX_ITEMS = 200;

// Normaliza código de unidade
function normalizeUnit(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/_/g, "-");
}

function toTs(value) {
  if (!value) return 0;
  const n = Number(value);
  if (!Number.isNaN(n) && n > 0) return n;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

async function loadCollection(store, prefix, max = MAX_ITEMS) {
  const result = await store.list({ prefix });
  // Carrega em paralelo (mais rápido que loop sequencial)
  const rows = (await Promise.all(
    result.blobs.map((blob) => store.get(blob.key, { type: "json" }))
  )).filter(Boolean);
  rows.sort((a, b) => toTs(b.created_at) - toTs(a.created_at));
  return rows.slice(0, max);
}

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const url = new URL(req.url);
  const unitRaw = String(url.searchParams.get("unit") || "").trim();

  // ✅ FIX: normaliza a unidade ao receber (resolve bug PEP e case-sensitivity)
  const unit = normalizeUnit(unitRaw);
  if (!unit) return json({ ok: false, error: "unit_required" }, 400);

  try {
    const store = getStore("fenix-sync-store");
    const [readers, books, reviews, loans] = await Promise.all([
      loadCollection(store, `state/${unit}/readers/`),
      loadCollection(store, `state/${unit}/books/`),
      loadCollection(store, `state/${unit}/reviews/`),
      loadCollection(store, `state/${unit}/loans/`)
    ]);

    const readerById = new Map(readers.map((r) => [String(r.id || ""), r]));
    const bookById = new Map(books.map((b) => [String(b.id || ""), b]));
    const now = Date.now();

    let activeLoans = 0;
    let overdue = 0;
    const loansView = loans.map((loan) => {
      const isReturned = !!loan?.returned_at;
      if (!isReturned) {
        activeLoans += 1;
        if (Number(loan?.due_at || 0) < now) overdue += 1;
      }
      return {
        ...loan,
        readerName: readerById.get(String(loan?.reader_id || ""))?.name || null,
        bookTitle: bookById.get(String(loan?.book_id || ""))?.title || null
      };
    });

    return json({
      ok: true,
      unit,
      summary: {
        unit,
        readers: readers.length,
        books: books.length,
        reviews: reviews.length,
        loans: loans.length,
        activeLoans,
        overdue
      },
      readers,
      books,
      reviews,
      loans: loansView
    });
  } catch (error) {
    return json({ ok: false, error: "master_unit_detail_failed", details: String(error?.message || error) }, 500);
  }
};
