import { UNIT_CODES, unitCollection, requireRole } from '../helpers.js';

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

    const now = Date.now();
    const summary = await Promise.all(UNIT_CODES.map(async (unit) => {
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
        activeLoans,
        overdue
      };
    }));

    summary.sort((a, b) => a.unit.localeCompare(b.unit));

    return res.status(200).json({ ok: true, summary, serverTime: now });
  } catch (error) {
    console.error('[MASTER-SUMMARY] Error:', error);
    return res.status(500).json({ ok: false, error: 'master_summary_failed', details: String(error?.message || error) });
  }
}
