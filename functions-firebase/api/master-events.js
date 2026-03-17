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

    const session = sessionDoc.data();
    if (session.role !== 'MASTER') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }

    // Get all master events
    const snapshot = await db.collection('master_events')
      .orderBy('timestamp', 'desc')
      .limit(100)
      .get();

    const events = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    return res.status(200).json({
      ok: true,
      events: events
    });
  } catch (error) {
    console.error('[MASTER-EVENTS] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
