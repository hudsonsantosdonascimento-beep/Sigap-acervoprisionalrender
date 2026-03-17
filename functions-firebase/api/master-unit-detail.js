import { listUnitCollectionData, normalizeUnit, requireRole } from '../helpers.js';

const MAX_ITEMS = 200;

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

function pickCreatedAt(row) {
  return row?.created_at ||
    row?.createdAt ||
    row?.updated_at ||
    row?.updatedAt ||
    row?.timestamp ||
    row?.dateTime?.timestamp ||
    0;
}

async function loadCollection(unit, name, max = MAX_ITEMS) {
  const rows = await listUnitCollectionData(unit, name);
  rows.sort((a, b) => toTs(pickCreatedAt(b)) - toTs(pickCreatedAt(a)));
  return rows.slice(0, max);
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

    const unitRaw = String(req.query?.unit || '').trim();
    const unit = normalizeUnit(unitRaw);
    if (!unit) {
      return res.status(400).json({ ok: false, error: 'unit_required' });
    }

    const [readers, books, reviews, loans] = await Promise.all([
      loadCollection(unit, 'readers'),
      loadCollection(unit, 'books'),
      loadCollection(unit, 'reviews'),
      loadCollection(unit, 'loans')
    ]);

    const readerById = new Map(readers.map((reader) => [String(reader.id || ''), reader]));
    const bookById = new Map(books.map((book) => [String(book.id || ''), book]));
    const now = Date.now();

    let activeLoans = 0;
    let overdue = 0;
    const loansView = loans.map((loan) => {
      const isReturned = !!loan?.returned_at || !!loan?.returnedAt;
      if (!isReturned) {
        activeLoans += 1;
        const dueAt = toTs(loan?.due_at || loan?.dueAt || 0);
        if (dueAt && dueAt < now) overdue += 1;
      }

      const reader = readerById.get(String(loan?.reader_id || loan?.readerId || ''));
      const book = bookById.get(String(loan?.book_id || loan?.bookId || ''));

      return {
        ...loan,
        readerName: reader?.name || reader?.fullName || null,
        bookTitle: book?.title || null
      };
    });

    return res.status(200).json({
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
    console.error('[MASTER-UNIT-DETAIL] Error:', error);
    return res.status(500).json({ ok: false, error: 'master_unit_detail_failed', details: String(error?.message || error) });
  }
}
