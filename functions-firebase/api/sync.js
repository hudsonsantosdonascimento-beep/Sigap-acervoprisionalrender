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

    const body = req.body || {};
    const unit = String(body?.unit || '').toUpperCase();
    const events = Array.isArray(body?.events) ? body.events : [];
    const lastSync = Number(body?.lastSync || 0);

    // Get session
    const sessionDoc = await db.collection('sessions').doc(token).get();
    if (!sessionDoc.exists) {
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }

    const session = sessionDoc.data();

    // Store events
    for (const event of events) {
      const eventId = `${unit}_${event.entity}_${event.id}_${Date.now()}`;
      await db.collection(`units/${unit}/events`).doc(eventId).set({
        ...event,
        unit: unit,
        userId: session.userId,
        timestamp: new Date(),
        synced: true
      });
    }

    const serverTime = Date.now();
    return res.status(200).json({
      ok: true,
      serverTime: serverTime,
      eventsProcessed: events.length
    });
  } catch (error) {
    console.error('[SYNC] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
