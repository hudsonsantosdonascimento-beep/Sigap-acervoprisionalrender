import { digits, normalizeLogin, normalizeUnit, putUser, requireRole, sha256 } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const auth = await requireRole(req, ['MASTER', 'ANALISTA']);
    if (!auth.ok) {
      return res.status(auth.error === 'forbidden' ? 403 : 401).json({ ok: false, error: auth.error });
    }

    const body = req.body || {};
    const fullName = String(body?.fullName || '').trim();
    const matricula = String(body?.matricula || '').trim();
    const cpf = digits(body?.cpf || '');
    const emailRaw = String(body?.email || '').trim();
    const unit = String(body?.unit || '').trim();
    const password = String(body?.password || '');

    if (!fullName || !matricula || cpf.length !== 11 || !unit || password.length < 8) {
      return res.status(400).json({ ok: false, error: 'invalid_director_payload' });
    }

    const safeMat = matricula.replace(/[^a-zA-Z0-9_.-]/g, '');
    const normalizedUnit = normalizeUnit(unit);
    const email = normalizeLogin(emailRaw) || `diretor.${safeMat || cpf}.${normalizedUnit.toLowerCase()}@fenix.local`;

    const user = {
      id: crypto.randomUUID(),
      role: 'DIRETOR',
      fullName,
      matricula,
      cpf,
      email,
      loginMode: 'cpf_or_matricula',
      passwordHash: await sha256(password),
      unit: normalizedUnit,
      active: true,
      createdAt: Date.now(),
      mustChangePassword: false,
      permissions: []
    };

    const saved = await putUser(user);

    return res.status(200).json({
      ok: true,
      director: {
        id: saved.id,
        fullName: saved.fullName,
        email: saved.email,
        unit: saved.unit,
        matricula: saved.matricula,
        cpf: saved.cpf
      }
    });
  } catch (error) {
    console.error('[ADMIN-CREATE-DIRECTOR] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
