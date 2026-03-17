import { getUserById, normalizeLogin, normalizeUnit, putUser, requireRole, sanitizePermissions } from '../helpers.js';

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
    const fullName = String(body?.fullName || '').trim();
    const email = normalizeLogin(body?.email || '');
    const permissions = Array.isArray(body?.permissions) ? body.permissions : undefined;

    if (!userId || !fullName || !email) {
      return res.status(400).json({ ok: false, error: 'invalid_update_payload' });
    }

    const user = await getUserById(userId);
    if (!user) {
      return res.status(404).json({ ok: false, error: 'user_not_found' });
    }

    if (auth.role === 'MASTER' || auth.role === 'ANALISTA') {
      if (user.role !== 'DIRETOR') {
        return res.status(403).json({ ok: false, error: 'master_can_update_only_director' });
      }
    }

    if (auth.role === 'DIRETOR') {
      const sameUnit = normalizeUnit(user.unit) === normalizeUnit(auth.unit);
      if (user.role !== 'COMUM' || !sameUnit) {
        return res.status(403).json({ ok: false, error: 'director_can_update_only_own_common' });
      }
    }

    const nextUser = {
      ...user,
      fullName,
      email,
      updatedAt: Date.now()
    };

    if (user.role === 'COMUM' && permissions) {
      const nextPermissions = sanitizePermissions(permissions);
      if (!nextPermissions.length) {
        return res.status(400).json({ ok: false, error: 'permissions_required' });
      }
      nextUser.permissions = nextPermissions;
    }

    const saved = await putUser(nextUser, { previousUser: user });

    return res.status(200).json({
      ok: true,
      user: {
        id: saved.id,
        fullName: saved.fullName,
        email: saved.email,
        unit: saved.unit,
        permissions: saved.permissions || []
      }
    });
  } catch (error) {
    console.error('[USERS-UPDATE] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
