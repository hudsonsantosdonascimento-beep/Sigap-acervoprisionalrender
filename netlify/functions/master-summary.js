import { getStore } from "./_store.js";
import { json, options, requireRole } from "./_auth.js";
import { isNeonAvailable, getSql } from "./_db.js";

const UNIT_CODES = ["PEA","PERCM","PEP","CPN","CPRPF","CP-MOSSORO","CPEAMN","PES","CP-NOVA-CRUZ","CP-CARAUBAS","CP-CEARA-MIRIM","CDP-APODI","CDP-PARNAMIRIM","CRT","CPJC-M","CPJC-F","UPCT","CPFPL"];

async function summaryViaNeon() {
  const sql = getSql();

  // Contagens de readers e books por unidade
  const counts = await sql`
    SELECT
      unit,
      entity,
      COUNT(*) AS total
    FROM fenix_kv
    WHERE namespace = 'fenix-sync-store'
      AND (
        key LIKE 'state/%/readers/%.json'
        OR key LIKE 'state/%/books/%.json'
        OR key LIKE 'state/%/loans/%.json'
      )
    GROUP BY unit, entity
  `;

  // Calcular empréstimos ativos e vencidos via fenix_kv (loans)
  const now = Date.now();
  const loansRaw = await sql`
    SELECT key, payload FROM fenix_kv
    WHERE namespace = 'fenix-sync-store'
      AND key LIKE 'state/%/loans/%.json'
  `;

  const unitMap = {};
  for (const unit of UNIT_CODES) {
    unitMap[unit] = { unit, readers: 0, books: 0, activeLoans: 0, overdue: 0 };
  }

  // Parse unit from key: state/{UNIT}/readers/{id}.json
  const keyUnitRegex = /^state\/([^/]+)\/([^/]+)\//;

  for (const row of loansRaw) {
    const m = String(row.key || "").match(keyUnitRegex);
    if (!m) continue;
    const unit = m[1].toUpperCase();
    if (!unitMap[unit]) continue;
    try {
      const loan = JSON.parse(row.payload);
      if (!loan || loan.returned_at) continue;
      unitMap[unit].activeLoans += 1;
      if (Number(loan.due_at || 0) < now) unitMap[unit].overdue += 1;
    } catch {}
  }

  // Counts from fenix_kv list query
  const readerBooksRaw = await sql`
    SELECT key FROM fenix_kv
    WHERE namespace = 'fenix-sync-store'
      AND (key LIKE 'state/%/readers/%.json' OR key LIKE 'state/%/books/%.json')
  `;

  for (const row of readerBooksRaw) {
    const m = String(row.key || "").match(keyUnitRegex);
    if (!m) continue;
    const unit = m[1].toUpperCase();
    const entity = m[2]; // 'readers' or 'books'
    if (!unitMap[unit]) continue;
    if (entity === "readers") unitMap[unit].readers += 1;
    else if (entity === "books") unitMap[unit].books += 1;
  }

  return Object.values(unitMap).sort((a, b) => a.unit.localeCompare(b.unit));
}

export default async (req) => {
  const pre = options(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);

  const auth = await requireRole(req, ["MASTER", "ANALISTA"]);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.error === "forbidden" ? 403 : 401);

  const now = Date.now();

  try {
    let summary;

    if (isNeonAvailable()) {
      // Caminho otimizado: Neon com queries eficientes
      summary = await summaryViaNeon();
    } else {
      // Caminho legado: Firebase/Blob com N+1 (mantido como fallback)
      const store = getStore("fenix-sync-store");
      const units = UNIT_CODES;
      summary = [];
      for (const unit of units) {
        const readers = await store.list({ prefix: `state/${unit}/readers/` });
        const books = await store.list({ prefix: `state/${unit}/books/` });
        const loans = await store.list({ prefix: `state/${unit}/loans/` });
        let activeLoans = 0;
        let overdue = 0;
        for (const loanBlob of loans.blobs) {
          const loan = await store.get(loanBlob.key, { type: "json" });
          if (!loan || loan.returned_at) continue;
          activeLoans += 1;
          if (Number(loan.due_at || 0) < now) overdue += 1;
        }
        summary.push({ unit, readers: readers.blobs.length, books: books.blobs.length, activeLoans, overdue });
      }
      summary.sort((a, b) => a.unit.localeCompare(b.unit));
    }

    return json({ ok: true, summary, serverTime: now });
  } catch (error) {
    return json({ ok: false, error: "master_summary_failed", details: String(error?.message || error) }, 500);
  }
};
