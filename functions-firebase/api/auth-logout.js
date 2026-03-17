import { db } from '../helpers.js';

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

    // Delete session
    await db.collection('sessions').doc(token).delete();

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('[AUTH-LOGOUT] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
