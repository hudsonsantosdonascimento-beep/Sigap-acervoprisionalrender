import { getStore } from "./_store.js";
import { json, options, requireRole } from "./_auth.js";

function toCsv(rows) {
  if (!rows.length) return "unit,readers,books,active_loans,overdue\n";
  const header = Object.keys(rows[0]).join(",");
  const body = rows.map((r) => Object.values(r).map((v) => `\"${String(v ?? "").replaceAll("\"", "\"\"")}\"`).join(",")).join("\n");
  return `${header}\n${body}\n`;
}

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const url = new URL(req.url);
  const format = (url.searchParams.get("format") || "json").toLowerCase();
  const store = getStore("fenix-sync-store");
  const all = await store.list({ prefix: "state/" });
  const units = [...new Set(all.blobs.map((b) => b.key.split("/")[1]).filter(Boolean))].sort();

  const rows = [];
  const now = Date.now();
  for (const unit of units) {
    const readers = await store.list({ prefix: `state/${unit}/readers/` });
    const books = await store.list({ prefix: `state/${unit}/books/` });
    const loans = await store.list({ prefix: `state/${unit}/loans/` });
    let activeLoans = 0;
    let overdue = 0;
    for (const blob of loans.blobs) {
      const loan = await store.get(blob.key, { type: "json" });
      if (!loan || loan.returned_at) continue;
      activeLoans += 1;
      if (Number(loan.due_at || 0) < now) overdue += 1;
    }
    rows.push({ unit, readers: readers.blobs.length, books: books.blobs.length, active_loans: activeLoans, overdue });
  }

  if (format === "excel" || format === "csv") {
    return new Response(toCsv(rows), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename=relatorio_fenix_${new Date().toISOString().slice(0, 10)}.csv`,
        "access-control-allow-origin": "*"
      }
    });
  }

  if (format === "word" || format === "doc") {
    const lines = rows.map((r) => `${r.unit} | leitores=${r.readers} | acervo=${r.books} | emprestados=${r.active_loans} | atrasados=${r.overdue}`);
    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename=relatorio_fenix_${new Date().toISOString().slice(0, 10)}.txt`,
        "access-control-allow-origin": "*"
      }
    });
  }

  if (format === "pdf") {
    return json({ ok: false, error: "pdf_requires_renderer", message: "Habilite um renderer de PDF server-side (Playwright ou API externa)." }, 501);
  }

  return json({ ok: true, generatedAt: now, rows });
};

