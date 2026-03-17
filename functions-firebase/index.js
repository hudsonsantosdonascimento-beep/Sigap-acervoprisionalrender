import functions from 'firebase-functions';
import { corsHandler } from './helpers.js';

// Import all functions
import * as authLogin from './api/auth-login.js';
import * as authLogout from './api/auth-logout.js';
import * as authStatus from './api/auth-status.js';
import * as authChangePassword from './api/auth-change-password.js';
import * as authSetupMaster from './api/auth-setup-master.js';
import * as sync from './api/sync.js';
import * as masterEvents from './api/master-events.js';
import * as masterReport from './api/master-report.js';
import * as masterSummary from './api/master-summary.js';
import * as masterUnitDetail from './api/master-unit-detail.js';
import * as pullUnitData from './api/pull-unit-data.js';
import * as reportsExport from './api/reports-export.js';
import * as backupSnapshot from './api/backup-snapshot.js';
import * as adminCreateDirector from './api/admin-create-director.js';
import * as directorCreateCommonUser from './api/director-create-common-user.js';
import * as directorResetPassword from './api/director-reset-password.js';
import * as usersDelete from './api/users-delete.js';
import * as usersUpdate from './api/users-update.js';
import * as health from './api/health.js';

// Main API Router
export const api = functions.https.onRequest((req, res) => {
  corsHandler(req, res, async () => {
    const path = req.path.replace('/api', '').split('/').filter(Boolean);
    
    if (!path.length) {
      return res.status(400).json({ error: 'invalid_endpoint' });
    }

    const endpoint = '/' + path.join('/');

    try {
      // Route to appropriate function
      switch (endpoint) {
        case '/health':
          return health.handler(req, res);
        case '/auth/login':
          return authLogin.handler(req, res);
        case '/auth/logout':
          return authLogout.handler(req, res);
        case '/auth/status':
          return authStatus.handler(req, res);
        case '/auth/change-password':
          return authChangePassword.handler(req, res);
        case '/auth/setup-master':
          return authSetupMaster.handler(req, res);
        case '/sync':
          return sync.handler(req, res);
        case '/master-events':
          return masterEvents.handler(req, res);
        case '/master-report':
          return masterReport.handler(req, res);
        case '/master-summary':
          return masterSummary.handler(req, res);
        case '/master-unit-detail':
          return masterUnitDetail.handler(req, res);
        case '/pull-unit-data':
          return pullUnitData.handler(req, res);
        case '/reports/export':
          return reportsExport.handler(req, res);
        case '/backup/snapshot':
          return backupSnapshot.handler(req, res);
        case '/admin/create-director':
          return adminCreateDirector.handler(req, res);
        case '/director/create-common-user':
          return directorCreateCommonUser.handler(req, res);
        case '/director/reset-password':
          return directorResetPassword.handler(req, res);
        case '/users/delete':
          return usersDelete.handler(req, res);
        case '/users/update':
          return usersUpdate.handler(req, res);
        default:
          return res.status(404).json({ error: 'endpoint_not_found' });
      }
    } catch (error) {
      console.error('[API] Error:', error);
      return res.status(500).json({ error: 'internal_server_error', message: error.message });
    }
  });
});
