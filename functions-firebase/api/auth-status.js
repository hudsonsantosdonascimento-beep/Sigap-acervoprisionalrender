import { db } from '../helpers.js';

export async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  try {
    const token = req.headers['x-session-token'] || req.headers['authorization']?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ ok: false, error: 'missing_token' });
    }

    // Get session
    const sessionDoc = await db.collection('sessions').doc(token).get();
    if (!sessionDoc.exists) {
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }

    const session = sessionDoc.data();
    if (session.expiresAt && new Date() > session.expiresAt.toDate()) {
      await db.collection('sessions').doc(token).delete();
      return res.status(401).json({ ok: false, error: 'token_expired' });
    }

    // Get user data
    const userDoc = await db.collection('users').doc(session.userId).get();
    const user = userDoc.exists ? userDoc.data() : null;

    return res.status(200).json({
      ok: true,
      authenticated: true,
      user: user ? {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        unit: user.unit,
        permissions: user.permissions || []
      } : null
    });
  } catch (error) {
    console.error('[AUTH-STATUS] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
