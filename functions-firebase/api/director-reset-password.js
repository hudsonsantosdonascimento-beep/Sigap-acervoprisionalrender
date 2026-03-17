import { generateTempPassword, getUserById, normalizeUnit, putUser, requireRole, sha256 } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const auth = await requireRole(req, ['DIRETOR', 'MASTER', 'ANALISTA']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    const body = req.body || {};
    const userId = String(body?.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'missing_user_id' });
    }

    const user = await getUserById(userId);
    if (!user) {
      return res.status(404).json({ ok: false, error: 'user_not_found' });
    }

    if (auth.role === 'DIRETOR') {
      const sameUnit = normalizeUnit(user.unit) === normalizeUnit(auth.unit);
      if (user.role !== 'COMUM' || !sameUnit) {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
    }

    const newPassword = String(body?.newPassword || generateTempPassword(8));
    if (newPassword.length < 4) {
      return res.status(400).json({ ok: false, error: 'password_too_short' });
    }

    const updatedUser = {
      ...user,
      passwordHash: await sha256(newPassword),
      mustChangePassword: true,
      updatedAt: Date.now()
    };

    await putUser(updatedUser, { previousUser: user });

    return res.status(200).json({
      ok: true,
      tempPassword: newPassword,
      userId: user.id,
      fullName: user.fullName
    });
  } catch (error) {
    console.error('[DIRECTOR-RESET-PASSWORD] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
