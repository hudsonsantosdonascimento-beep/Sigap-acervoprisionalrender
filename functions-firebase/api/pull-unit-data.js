import { listUnitCollectionData, listUsersByRoleAndUnit, normalizeUnit, requireRole } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const body = req.body || {};
    const unitRaw = String(body?.unit || '').trim();
    const unit = normalizeUnit(unitRaw);

    if (!unit) {
      return res.status(400).json({ ok: false, error: 'unit_required' });
    }

    const auth = await requireRole(req, ['MASTER', 'ANALISTA', 'DIRETOR', 'COMUM']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    if (auth.role === 'DIRETOR' || auth.role === 'COMUM') {
      const authUnit = normalizeUnit(auth.unit || '');
      if (authUnit && authUnit !== unit) {
        return res.status(403).json({ ok: false, error: 'unit_access_forbidden' });
      }
    }

    const [
      readers,
      books,
      loans,
      reviews,
      auditLogs,
      commonUsers,
      directors
    ] = await Promise.all([
      listUnitCollectionData(unit, 'readers'),
      listUnitCollectionData(unit, 'books'),
      listUnitCollectionData(unit, 'loans'),
      listUnitCollectionData(unit, 'reviews'),
      listUnitCollectionData(unit, 'audit'),
      listUsersByRoleAndUnit('COMUM', unit),
      listUsersByRoleAndUnit('DIRETOR', unit)
    ]);

    const now = Date.now();
    const activeLoansCount = loans.filter((loan) => !loan?.returned_at && !loan?.returnedAt).length;
    const overdueCount = loans.filter((loan) => {
      if (loan?.returned_at || loan?.returnedAt) return false;
      const dueAt = Number(loan?.due_at || loan?.dueAt || 0);
      return dueAt > 0 && dueAt < now;
    }).length;

    return res.status(200).json({
      ok: true,
      unit,
      readers,
      books,
      loans,
      reviews,
      auditLogs,
      commonUsers,
      directors,
      serverTime: now,
      stats: {
        readersCount: readers.length,
        booksCount: books.length,
        loansCount: loans.length,
        activeLoansCount,
        overdueCount,
        reviewsCount: reviews.length
      }
    });
  } catch (error) {
    console.error('[PULL-UNIT-DATA] Error:', error);
    return res.status(500).json({ ok: false, error: 'pull_data_failed', details: String(error?.message || error) });
  }
}
