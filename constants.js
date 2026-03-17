// Arquivo de constantes já definidas no app.js
// Adicione isso NO INICIO do seu app.js ou em um arquivo separado

// Chaves de Storage
const AUTH_TOKEN_KEY = 'auth_token_firebase';
const RUNTIME_SESSION_KEY = 'runtime_session_firebase';
const OFFLINE_AUTH_CACHE_KEY = 'offline_auth_cache_firebase';
const OFFLINE_LAST_SESSION_KEY = 'offline_last_session_firebase';
const OFFLINE_AUTH_TTL_DAYS = 7; // Cache válido por 7 dias

// Unit codes (unidades prisionais)
const UNIT_CODES = [
  'PEA', 'PERCM', 'PEP', 'CPN', 'CPRPF', 'CP-MOSSORO', 'CPEAMN', 'PES',
  'CP-NOVA-CRUZ', 'CP-CARAUBAS', 'CP-CEARA-MIRIM', 'CDP-APODI',
  'CDP-PARNAMIRIM', 'CRT', 'CPJC-M', 'CPJC-F', 'UPCT', 'CPFPL'
];

// Detector de dispositivo
const DEVICE_DETECTOR = {
  getDeviceType() {
    const ua = navigator.userAgent;
    if (/mobile|android|iphone|ipad|phone|tablet/i.test(ua)) {
      return /android/i.test(ua) ? 'ANDROID' : 'IOS';
    }
    return 'WEB';
  },
  getDeviceName() {
    const ua = navigator.userAgent;
    if (/iphone/i.test(ua)) return 'iPhone';
    if (/ipad/i.test(ua)) return 'iPad';
    if (/android/i.test(ua)) return 'Android';
    if (/chrome/i.test(ua)) return 'Chrome';
    if (/safari/i.test(ua)) return 'Safari';
    if (/firefox/i.test(ua)) return 'Firefox';
    if (/edge/i.test(ua)) return 'Edge';
    return 'Unknown';
  }
};

// Funções auxiliares normalizadoras
function normalizeUnitCode(code) {
  if (!code) return null;
  const normalized = String(code)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/_/g, '-');
  return UNIT_CODES.includes(normalized) ? normalized : null;
}
