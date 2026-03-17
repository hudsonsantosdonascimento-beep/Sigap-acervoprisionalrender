import { digits, generateTempPassword, listUsersByRoleAndUnit, normalizeLogin, putUser, requireRole, sanitizePermissions, sha256 } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const auth = await requireRole(req, ['DIRETOR']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    const unit = auth.unit || null;
    const existing = unit ? await listUsersByRoleAndUnit('COMUM', unit) : [];
    if (existing.length >= 2) {
      return res.status(409).json({ ok: false, error: 'common_user_limit_reached', limit: 2 });
    }

    const body = req.body || {};
    const fullName = String(body?.fullName || '').trim();
    const matricula = String(body?.matricula || '').trim();
    const cpf = digits(body?.cpf || '');
    const email = normalizeLogin(body?.email || '');
    const tempPassword = String(body?.tempPassword || cpf || generateTempPassword(8));
    const permissions = sanitizePermissions(body?.permissions || []);

    if (!fullName || !matricula || cpf.length !== 11 || !email) {
      return res.status(400).json({ ok: false, error: 'invalid_common_payload' });
    }

    if (!permissions.length) {
      return res.status(400).json({ ok: false, error: 'permissions_required' });
    }

    const user = {
      id: crypto.randomUUID(),
      role: 'COMUM',
      fullName,
      matricula,
      cpf,
      email,
      loginMode: 'email',
      passwordHash: await sha256(tempPassword),
      unit,
      active: true,
      createdAt: Date.now(),
      mustChangePassword: true,
      permissions
    };

    const saved = await putUser(user);
    const remainingSlots = Math.max(0, 2 - (existing.length + 1));

    return res.status(200).json({
      ok: true,
      commonUser: {
        id: saved.id,
        fullName: saved.fullName,
        email: saved.email,
        unit: saved.unit,
        permissions: saved.permissions || [],
        matricula: saved.matricula,
        cpf: saved.cpf
      },
      tempPassword,
      remainingSlots
    });
  } catch (error) {
    console.error('[DIRECTOR-CREATE-COMMON] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
