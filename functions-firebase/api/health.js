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

    const sessionDoc = await db.collection('sessions').doc(token).get();
    if (!sessionDoc.exists) {
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }

    return res.status(200).json({
      ok: true,
      status: 'health_check_ok',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[HEALTH] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
