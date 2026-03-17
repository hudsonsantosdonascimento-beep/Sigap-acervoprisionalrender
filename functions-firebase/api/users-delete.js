import { deleteUser, getUserById, normalizeUnit, requireRole } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const auth = await requireRole(req, ['MASTER', 'ANALISTA', 'DIRETOR']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    const body = req.body || {};
    const userId = String(body?.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'user_id_required' });
    }

    const user = await getUserById(userId);
    if (!user) {
      return res.status(404).json({ ok: false, error: 'user_not_found' });
    }

    if (auth.role === 'MASTER' || auth.role === 'ANALISTA') {
      if (user.role !== 'DIRETOR') {
        return res.status(403).json({ ok: false, error: 'master_can_delete_only_director' });
      }
    }

    if (auth.role === 'DIRETOR') {
      const sameUnit = normalizeUnit(user.unit) === normalizeUnit(auth.unit);
      if (user.role !== 'COMUM' || !sameUnit) {
        return res.status(403).json({ ok: false, error: 'director_can_delete_only_own_common' });
      }
    }

    await deleteUser(user);
    return res.status(200).json({ ok: true, deletedId: userId });
  } catch (error) {
    console.error('[USERS-DELETE] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
