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

    // Get summary report
    const units = [
      'PEA', 'PERCM', 'PEP', 'CPN', 'CPRPF', 'CP-MOSSORO', 'CPEAMN', 'PES',
      'CP-NOVA-CRUZ', 'CP-CARAUBAS', 'CP-CEARA-MIRIM', 'CDP-APODI', 
      'CDP-PARNAMIRIM', 'CRT', 'CPJC-M', 'CPJC-F', 'UPCT', 'CPFPL'
    ];

    const reports = [];
    for (const unit of units) {
      const snapshot = await db.collection(`units/${unit}/summary`).get();
      const doc = snapshot.docs[0];
      if (doc) {
        reports.push({
          unit: unit,
          ...doc.data()
        });
      }
    }

    return res.status(200).json({
      ok: true,
      reports: reports,
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('[MASTER-REPORT] Error:', error);
    return res.status(500).json({ ok: false, error: 'internal_server_error' });
  }
}
