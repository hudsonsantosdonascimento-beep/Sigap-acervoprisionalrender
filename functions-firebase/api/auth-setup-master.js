import { digits, hasMasterUser, normalizeLogin, putUser, sha256 } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const alreadyHasMaster = await hasMasterUser();
    if (alreadyHasMaster) {
      return res.status(409).json({ ok: false, error: 'master_already_exists' });
    }

    const body = req.body || {};
    const fullName = String(body?.fullName || '').trim();
    const matricula = String(body?.matricula || '').trim();
    const cpf = digits(body?.cpf || '');
    const email = normalizeLogin(body?.email || '');
    const loginMode = body?.loginMode === 'matricula' ? 'matricula' : 'cpf';
    const password = String(body?.password || '').trim();

    if (!fullName || !matricula || cpf.length !== 11 || !email || password.length < 8) {
      return res.status(400).json({ ok: false, error: 'invalid_master_payload' });
    }

    const master = {
      id: crypto.randomUUID(),
      role: 'MASTER',
      fullName,
      matricula,
      cpf,
      email,
      loginMode,
      passwordHash: await sha256(password),
      unit: 'MASTER',
      createdAt: Date.now(),
      active: true
    };

    await putUser(master);
    return res.status(200).json({ ok: true, masterId: master.id });
  } catch (error) {
    console.error('[AUTH-SETUP-MASTER] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
