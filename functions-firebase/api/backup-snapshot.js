import { db, normalizeUnit, readSession } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const session = await readSession(req);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }

    const body = req.body || {};
    const snapshot = body?.snapshot || {};
    const unitRaw = String(body?.unit || session.unit || 'MASTER');
    const unit = normalizeUnit(unitRaw) || 'MASTER';

    const docRef = await db.collection('backups').add({
      unit,
      role: session.role,
      userId: session.userId,
      createdAt: Date.now(),
      snapshot
    });

    return res.status(200).json({ ok: true, backupKey: docRef.id });
  } catch (error) {
    console.error('[BACKUP-SNAPSHOT] Error:', error);
    return res.status(500).json({ ok: false, error: 'backup_failed', details: String(error?.message || error) });
  }
}
