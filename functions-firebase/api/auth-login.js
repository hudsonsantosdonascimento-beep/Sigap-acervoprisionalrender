import { db, corsHandler } from '../helpers.js';
import { normalizeLogin, digits, sha256, putUser, randomToken } from '../helpers.js';

const DEFAULT_MASTER = {
  email: 'hudsonsantosdonascimento@gmail.com',
  password: 'Hd_030506',
  fullName: 'Hudson Santos do Nascimento',
  matricula: 'MASTER-001',
  cpf: '00000000000'
};

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const body = req.body || {};
    const password = String(body?.password || '');
    const unit = String(body?.unit || '').trim();
    const identifierRaw = String(body?.identifier || body?.email || body?.cpf || body?.matricula || '');
    
    const raw = String(identifierRaw || '').trim();
    const onlyDigits = digits(raw);
    const identifier = raw.includes('@')
      ? normalizeLogin(raw)
      : (raw === onlyDigits ? onlyDigits : normalizeLogin(raw));

    if (!identifier || !password) {
      return res.status(400).json({ ok: false, error: 'invalid_login_payload' });
    }

    // Get user by login
    let user = await getUserByLogin(identifier);

    // Master hardcoded login
    if (normalizeLogin(identifier) === DEFAULT_MASTER.email) {
      const givenHash = await sha256(password);
      const masterHash = await sha256(DEFAULT_MASTER.password);
      
      if (givenHash === masterHash) {
        if (!user || user.role !== 'MASTER') {
          const master = {
            id: user?.id || crypto.randomUUID(),
            role: 'MASTER',
            fullName: DEFAULT_MASTER.fullName,
            matricula: DEFAULT_MASTER.matricula,
            cpf: DEFAULT_MASTER.cpf,
            email: DEFAULT_MASTER.email,
            loginMode: 'email',
            passwordHash: masterHash,
            unit: 'MASTER',
            createdAt: user?.createdAt || Date.now(),
            active: true,
            permissions: []
          };
          await putUser(master);
          user = master;
        }
      }
    }

    if (!user || !user.active) {
      return res.status(401).json({ ok: false, error: 'invalid_credentials' });
    }

    // Validate unit if needed
    const mustValidateUnit = user.role === 'DIRETOR' || user.role === 'COMUM';
    const normalizeUnit = (v) => String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/_/g, '-');

    if (mustValidateUnit && unit && user.unit && normalizeUnit(user.unit) !== normalizeUnit(unit)) {
      return res.status(403).json({ ok: false, error: 'unit_mismatch' });
    }

    // Verify password
    const hash = await sha256(password);
    if (hash !== user.passwordHash) {
      return res.status(401).json({ ok: false, error: 'invalid_credentials' });
    }

    // Create session
    const token = randomToken();
    const sessionDoc = {
      userId: user.id,
      token: token,
      role: user.role,
      unit: user.unit,
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    };

    await db.collection('sessions').doc(token).set(sessionDoc);

    return res.status(200).json({
      ok: true,
      token: token,
      role: user.role,
      unit: user.unit,
      permissions: sessionDoc.permissions,
      mustChangePassword: !!user.mustChangePassword,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        matricula: user.matricula,
        cpf: user.cpf
      }
    });
  } catch (error) {
    console.error('[AUTH-LOGIN] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}

async function getUserByLogin(identifier) {
  try {
    const doc = await db.collection('auth_index').doc(normalizeLogin(identifier)).get();
    if (!doc.exists) return null;
    
    const userId = doc.data().userId;
    const userDoc = await db.collection('users').doc(userId).get();
    return userDoc.exists ? { id: userId, ...userDoc.data() } : null;
  } catch (error) {
    console.error('[DB] getUserByLogin error:', error);
    return null;
  }
}
