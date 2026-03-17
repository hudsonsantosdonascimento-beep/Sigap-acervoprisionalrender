import { UNIT_CODES, unitCollection, requireRole } from '../helpers.js';

function toCsv(rows) {
  if (!rows.length) return 'unit,readers,books,active_loans,overdue\n';
  const header = Object.keys(rows[0]).join(',');
  const body = rows.map((row) => Object.values(row)
    .map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`)
    .join(','))
    .join('\n');
  return `${header}\n${body}\n`;
}

function toTs(value) {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const asNumber = Number(value);
    if (!Number.isNaN(asNumber) && asNumber > 0) return asNumber;
    const asDate = new Date(value);
    return Number.isNaN(asDate.getTime()) ? 0 : asDate.getTime();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value.toDate === 'function') {
    const asDate = value.toDate();
    return asDate instanceof Date ? asDate.getTime() : 0;
  }
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  return 0;
}

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const auth = await requireRole(req, ['MASTER', 'ANALISTA']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    const format = String(req.query?.format || 'json').toLowerCase();
    const now = Date.now();

    const rows = await Promise.all(UNIT_CODES.map(async (unit) => {
      const [readersSnap, booksSnap, loansSnap] = await Promise.all([
        unitCollection(unit, 'readers').get(),
        unitCollection(unit, 'books').get(),
        unitCollection(unit, 'loans').get()
      ]);

      let activeLoans = 0;
      let overdue = 0;
      for (const doc of loansSnap.docs) {
        const loan = doc.data() || {};
        const returnedAt = loan.returned_at || loan.returnedAt;
        if (returnedAt) continue;
        activeLoans += 1;
        const dueAt = toTs(loan.due_at || loan.dueAt || 0);
        if (dueAt && dueAt < now) overdue += 1;
      }

      return {
        unit,
        readers: readersSnap.size,
        books: booksSnap.size,
        active_loans: activeLoans,
        overdue
      };
    }));

    if (format === 'excel' || format === 'csv') {
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename=relatorio_fenix_${new Date().toISOString().slice(0, 10)}.csv`);
      return res.status(200).send(toCsv(rows));
    }

    if (format === 'word' || format === 'doc') {
      const lines = rows.map((row) => `${row.unit} | leitores=${row.readers} | acervo=${row.books} | emprestados=${row.active_loans} | atrasados=${row.overdue}`);
      res.set('Content-Type', 'text/plain; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename=relatorio_fenix_${new Date().toISOString().slice(0, 10)}.txt`);
      return res.status(200).send(lines.join('\n'));
    }

    if (format === 'pdf') {
      return res.status(501).json({
        ok: false,
        error: 'pdf_requires_renderer',
        message: 'Habilite um renderer de PDF server-side (Playwright ou API externa).'
      });
    }

    return res.status(200).json({ ok: true, generatedAt: now, rows });
  } catch (error) {
    console.error('[REPORTS-EXPORT] Error:', error);
    return res.status(500).json({ ok: false, error: 'reports_export_failed', details: String(error?.message || error) });
  }
}
