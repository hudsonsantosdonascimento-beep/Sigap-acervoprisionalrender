// ============================================================================
// FIREBASE CONFIGURATION - PURE FIREBASE SETUP
// ============================================================================
// Get these values from: Firebase Console → Project Settings → Your Apps → Web
// ============================================================================

const FIREBASE_CONFIG = {
  apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyDBwFQpjHmwY5JtwNY7t2l6-bpQMPgSLe0',
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'sigap-acervoprisional.firebaseapp.com',
  projectId: process.env.FIREBASE_PROJECT_ID || 'sigap-acervoprisional',
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'sigap-acervoprisional.firebasestorage.app',
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '595406167127',
  appId: process.env.FIREBASE_APP_ID || '1:595406167127:web:290509ccd76c98252a1712'
};

// Detect environment - always use Firebase hosting URL in production
const IS_PRODUCTION = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
const API_URL = IS_PRODUCTION 
  ? window.location.origin 
  : 'http://localhost:5001/sigap-acervoprisional/us-central1';

// Endpoints da API
const API_ENDPOINTS = {
  LOGIN: '/api/auth/login',
  LOGOUT: '/api/auth/logout',
  STATUS: '/api/auth/status',
  CHANGE_PASSWORD: '/api/auth/change-password',
  SYNC: '/api/sync',
  MASTER_EVENTS: '/api/master-events',
  MASTER_REPORT: '/api/master-report',
  PULL_UNIT_DATA: '/api/pull-unit-data',
  REPORTS_EXPORT: '/api/reports/export',
  BACKUP_SNAPSHOT: '/api/backup/snapshot',
  ADMIN_CREATE_DIRECTOR: '/api/admin/create-director',
  DIRECTOR_CREATE_COMMON: '/api/director/create-common-user',
  USERS_DELETE: '/api/users/delete',
  USERS_UPDATE: '/api/users/update',
  HEALTH: '/api/health'
};

// Helper para fazer requisições autenticadas
async function fetchWithAuth(endpoint, options = {}) {
  const token = localStorage.getItem('auth_token_firebase') || sessionStorage.getItem('auth_token_firebase');
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (token) {
    headers['x-session-token'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 401) {
    // Token expirado ou inválido
    localStorage.removeItem('auth_token_firebase');
    sessionStorage.removeItem('auth_token_firebase');
    window.location.href = '/';
  }

  return response;
}

// Exportar configuração
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FIREBASE_CONFIG, API_ENDPOINTS, fetchWithAuth, API_URL };
}
