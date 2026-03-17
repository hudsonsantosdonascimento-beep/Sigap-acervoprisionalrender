import { db, sha256 } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  try {
    const token = req.headers['x-session-token'] || req.headers['authorization']?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ ok: false, error: 'missing_token' });
    }

    const body = req.body || {};
    const currentPassword = String(body?.currentPassword || body?.oldPassword || '');
    const newPassword = String(body?.newPassword || '');

    if (!currentPassword || newPassword.length < 8 || currentPassword === newPassword) {
      return res.status(400).json({ ok: false, error: 'invalid_password_payload' });
    }

    // Get session
    const sessionDoc = await db.collection('sessions').doc(token).get();
    if (!sessionDoc.exists) {
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }

    const session = sessionDoc.data();
    const userDoc = await db.collection('users').doc(session.userId).get();
    if (!userDoc.exists) {
      return res.status(404).json({ ok: false, error: 'user_not_found' });
    }

    const user = userDoc.data();
    const oldHash = await sha256(currentPassword);

    if (oldHash !== user.passwordHash) {
      return res.status(401).json({ ok: false, error: 'invalid_current_password' });
    }

    const newHash = await sha256(newPassword);
    await db.collection('users').doc(session.userId).update({
      passwordHash: newHash,
      mustChangePassword: false,
      updatedAt: new Date()
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('[AUTH-CHANGE-PASSWORD] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
