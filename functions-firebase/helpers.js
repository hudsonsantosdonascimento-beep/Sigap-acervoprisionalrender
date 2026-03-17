import admin from 'firebase-admin';
import cors from 'cors';

function parseServiceAccountFromEnv() {
  const raw = String(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    process.env.GCP_SERVICE_ACCOUNT_JSON ||
    ''
  ).trim();

  if (!raw) return null;

  try {
    const decoded = raw.startsWith('{')
      ? raw
      : Buffer.from(raw, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(decoded);

    if (serviceAccount.private_key) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }

    return serviceAccount;
  } catch (error) {
    console.error('[FIREBASE] Invalid service account JSON:', error.message);
    throw new Error('invalid_firebase_service_account');
  }
}

if (!admin.apps.length) {
  const serviceAccount = parseServiceAccountFromEnv();

  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id
    });
  } else {
    admin.initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || undefined
    });
  }
}

const db = admin.firestore();
const corsHandler = cors({ origin: true });

export const UNIT_CODES = [
  'PEA',
  'PERCM',
  'PEP',
  'CPN',
  'CPRPF',
  'CP-MOSSORO',
  'CPEAMN',
  'PES',
  'CP-NOVA-CRUZ',
  'CP-CARAUBAS',
  'CP-CEARA-MIRIM',
  'CDP-APODI',
  'CDP-PARNAMIRIM',
  'CRT',
  'CPJC-M',
  'CPJC-F',
  'UPCT',
  'CPFPL'
];

export const COMMON_ALLOWED_PERMISSIONS = [
  'QUICK_SEARCH',
  'OVERDUE_VIEW',
  'BOOK_UPSERT',
  'LOAN_UPSERT',
  'LOAN_RETURN'
];

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(text || ''));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeLogin(value) {
  return String(value || '').trim().toLowerCase();
}

export function digits(value) {
  return String(value || '').replace(/\D+/g, '');
}

export function normalizeUnit(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-');
}

export function sanitizePermissions(list) {
  return [...new Set((Array.isArray(list) ? list : [])
    .map((item) => String(item || '').trim().toUpperCase())
    .filter((item) => COMMON_ALLOWED_PERMISSIONS.includes(item)))];
}

export function randomToken() {
  return crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
}

export function generateTempPassword(length = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let password = '';

  for (let index = 0; index < length; index += 1) {
    password += alphabet[Math.floor(Math.random() * alphabet.length)];
  }

  return password;
}

export function publicUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    fullName: user.fullName || null,
    email: user.email || null,
    matricula: user.matricula || null,
    cpf: user.cpf || null,
    role: user.role || null,
    unit: user.unit || null,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    mustChangePassword: !!user.mustChangePassword
  };
}

function userIndexKeys(user) {
  return [...new Set([
    user?.email ? normalizeLogin(user.email) : '',
    user?.cpf ? digits(user.cpf) : '',
    user?.matricula ? normalizeLogin(user.matricula) : ''
  ].filter(Boolean))];
}

function unitMembershipCollectionForRole(role) {
  if (role === 'DIRETOR') return 'directors';
  if (role === 'COMUM') return 'common_users';
  return null;
}

function buildUnitMembership(user) {
  return {
    id: user.id,
    fullName: user.fullName || null,
    email: user.email || null,
    unit: user.unit || null,
    role: user.role || null,
    matricula: user.matricula || null,
    cpf: user.cpf || null,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    active: user.active !== false,
    createdAt: user.createdAt || Date.now(),
    updatedAt: user.updatedAt || Date.now()
  };
}

function batchDeleteUserIndexes(batch, user) {
  for (const key of userIndexKeys(user)) {
    batch.delete(db.collection('auth_index').doc(key));
  }
}

function batchSetUserIndexes(batch, user) {
  for (const key of userIndexKeys(user)) {
    batch.set(db.collection('auth_index').doc(key), {
      userId: user.id
    });
  }
}

function batchDeleteUnitMembership(batch, user) {
  const collectionName = unitMembershipCollectionForRole(user?.role);
  const unit = normalizeUnit(user?.unit);

  if (!collectionName || !unit || !user?.id) return;

  batch.delete(unitCollection(unit, collectionName).doc(user.id));
}

function batchSetUnitMembership(batch, user) {
  const collectionName = unitMembershipCollectionForRole(user?.role);
  const unit = normalizeUnit(user?.unit);

  if (!collectionName || !unit || !user?.id) return;

  if (user.active === false) {
    batch.delete(unitCollection(unit, collectionName).doc(user.id));
    return;
  }

  batch.set(unitCollection(unit, collectionName).doc(user.id), buildUnitMembership(user));
}

export function unitCollection(unit, collectionName) {
  return db.collection('units').doc(normalizeUnit(unit)).collection(collectionName);
}

export async function listUnitCollectionData(unit, collectionName) {
  const snapshot = await unitCollection(unit, collectionName).get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data()
  }));
}

export async function listUsersByRoleAndUnit(role, unit) {
  const collectionName = unitMembershipCollectionForRole(role);
  const normalizedUnit = normalizeUnit(unit);

  if (!collectionName || !normalizedUnit) return [];

  const snapshot = await unitCollection(normalizedUnit, collectionName).get();
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data()
  }));
}

export async function getUserById(userId) {
  if (!userId) return null;

  const doc = await db.collection('users').doc(String(userId)).get();
  if (!doc.exists) return null;

  return {
    id: doc.id,
    ...doc.data()
  };
}

export async function getUserByLogin(identifier) {
  const lookupKeys = [...new Set([
    normalizeLogin(identifier),
    digits(identifier)
  ].filter(Boolean))];

  for (const key of lookupKeys) {
    const indexDoc = await db.collection('auth_index').doc(key).get();
    if (!indexDoc.exists) continue;

    const userId = indexDoc.data()?.userId;
    if (!userId) continue;

    const user = await getUserById(userId);
    if (user) return user;
  }

  return null;
}

export async function putUser(inputUser, { previousUser = null } = {}) {
  const user = {
    ...inputUser,
    id: inputUser.id || crypto.randomUUID(),
    email: inputUser.email ? normalizeLogin(inputUser.email) : null,
    cpf: inputUser.cpf ? digits(inputUser.cpf) : null,
    matricula: inputUser.matricula ? String(inputUser.matricula).trim() : null,
    unit: inputUser.unit ? normalizeUnit(inputUser.unit) : null,
    active: inputUser.active !== false,
    permissions: sanitizePermissions(inputUser.permissions),
    createdAt: inputUser.createdAt || previousUser?.createdAt || Date.now(),
    updatedAt: Date.now()
  };

  const currentUser = previousUser || await getUserById(user.id);
  const batch = db.batch();

  if (currentUser) {
    batchDeleteUserIndexes(batch, currentUser);
    batchDeleteUnitMembership(batch, currentUser);
  }

  batch.set(db.collection('users').doc(user.id), user);
  batchSetUserIndexes(batch, user);
  batchSetUnitMembership(batch, user);

  if (user.role === 'MASTER' && user.active !== false) {
    batch.set(db.collection('system').doc('setup'), {
      hasMaster: true,
      masterUserId: user.id,
      updatedAt: Date.now()
    }, { merge: true });
  }

  await batch.commit();
  return user;
}

export async function deleteUser(user) {
  if (!user?.id) return false;

  const batch = db.batch();
  batch.delete(db.collection('users').doc(user.id));
  batchDeleteUserIndexes(batch, user);
  batchDeleteUnitMembership(batch, user);

  const activeSessionRef = db.collection('active_sessions').doc(user.id);
  const activeSessionDoc = await activeSessionRef.get();

  if (activeSessionDoc.exists) {
    const activeToken = activeSessionDoc.data()?.token;
    if (activeToken) {
      batch.delete(db.collection('sessions').doc(activeToken));
    }
    batch.delete(activeSessionRef);
  }

  const sessionSnapshot = await db.collection('sessions').where('userId', '==', user.id).get();
  for (const doc of sessionSnapshot.docs) {
    batch.delete(doc.ref);
  }

  await batch.commit();
  return true;
}

export async function hasMasterUser() {
  const setupDoc = await db.collection('system').doc('setup').get();
  return !!setupDoc.data()?.hasMaster || !!setupDoc.data()?.masterUserId;
}

export function getTokenFromRequest(req) {
  const authorization = req.headers?.authorization || req.headers?.Authorization || '';
  const bearerToken = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';

  return bearerToken ||
    req.headers?.['x-session-token'] ||
    req.headers?.['X-Session-Token'] ||
    '';
}

export async function createSession(user) {
  const token = randomToken();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const activeSessionRef = db.collection('active_sessions').doc(user.id);
  const previousActive = await activeSessionRef.get();
  const batch = db.batch();

  if (previousActive.exists) {
    const previousToken = previousActive.data()?.token;
    if (previousToken) {
      batch.delete(db.collection('sessions').doc(previousToken));
    }
  }

  const session = {
    token,
    userId: user.id,
    role: user.role,
    unit: user.unit || null,
    permissions: sanitizePermissions(user.permissions),
    createdAt: Date.now(),
    expiresAt
  };

  batch.set(db.collection('sessions').doc(token), session);
  batch.set(activeSessionRef, {
    token,
    expiresAt
  });

  await batch.commit();
  return session;
}

export async function revokeSession(token, userId = null) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken && !userId) return;

  const batch = db.batch();

  if (cleanToken) {
    batch.delete(db.collection('sessions').doc(cleanToken));
  }

  if (userId) {
    const activeSessionRef = db.collection('active_sessions').doc(userId);
    const activeSessionDoc = await activeSessionRef.get();
    const activeToken = activeSessionDoc.data()?.token;

    if (!activeToken || activeToken === cleanToken) {
      batch.delete(activeSessionRef);
    }
  }

  await batch.commit();
}

function resolveExpiresAtMs(value) {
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

export async function getSession(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return null;

  const doc = await db.collection('sessions').doc(cleanToken).get();
  if (!doc.exists) return null;

  const session = doc.data();
  const expiresAt = resolveExpiresAtMs(session?.expiresAt);

  if (!expiresAt || expiresAt < Date.now()) {
    await revokeSession(cleanToken, session?.userId || null);
    return null;
  }

  if (session?.userId) {
    const activeSessionDoc = await db.collection('active_sessions').doc(session.userId).get();
    const activeToken = activeSessionDoc.data()?.token;

    if (activeToken && activeToken !== cleanToken) {
      return null;
    }
  }

  return {
    token: cleanToken,
    ...session
  };
}

export async function readSession(req) {
  const token = getTokenFromRequest(req);
  if (!token) return null;

  const session = await getSession(token);
  if (!session) return null;

  const user = await getUserById(session.userId);
  if (!user || user.active === false) {
    await revokeSession(token, session.userId || null);
    return null;
  }

  return {
    ...session,
    role: session.role || user.role,
    unit: session.unit || user.unit || null,
    permissions: sanitizePermissions(user.permissions?.length ? user.permissions : session.permissions),
    user
  };
}

export async function requireRole(req, allowedRoles = []) {
  const session = await readSession(req);

  if (!session) {
    return { ok: false, error: 'unauthorized' };
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length && !allowedRoles.includes(session.role)) {
    return { ok: false, error: 'forbidden', session };
  }

  return {
    ok: true,
    session,
    user: session.user,
    role: session.role,
    unit: session.unit,
    permissions: session.permissions || []
  };
}

export { db, corsHandler, admin };
