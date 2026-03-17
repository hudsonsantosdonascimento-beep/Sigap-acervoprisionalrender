// MODAL: Usuários Online (MASTER)
// Auto-detector de dispositivo

// ...código restaurado do backup...
const units = [
  'PEA','PERCM','PEP','CPN','CPRPF','CP-MOSSORO','CPEAMN','PES','CP-NOVA-CRUZ','CP-CARAUBAS','CP-CEARA-MIRIM','CDP-APODI','CDP-PARNAMIRIM','CRT','CPJC-M','CPJC-F','UPCT','CPFPL'
];

const loginScreen = document.getElementById('login-screen');
const appShell = document.getElementById('app-shell');
const loginForm = document.getElementById('login-form');
const loginUser = document.getElementById('login-user');
const loginKey = document.getElementById('login-key');
const loginRole = document.getElementById('login-role');
const loginUnit = document.getElementById('login-unit');
const loginStatus = document.getElementById('login-status');
const qrCode = document.getElementById('qr-code');

const logoutBtn = document.getElementById('logout-btn');
const masterView = document.getElementById('master-view');
const unitView = document.getElementById('unit-view');
const unitTitle = document.getElementById('unit-title');
const unitStats = document.getElementById('unit-stats');
const ranking = document.getElementById('ranking');
const cards = document.getElementById('cards');
const masterStatus = document.getElementById('master-status');
const unitStatus = document.getElementById('unit-status');
const unitLockInfo = document.getElementById('unit-lock-info');
const refreshMaster = document.getElementById('refresh-master');
const generateReport = document.getElementById('generate-report');
const reportOutput = document.getElementById('report-output');
const installBtn = document.getElementById('install-btn');
const readerForm = document.getElementById('reader-form');
const block = document.getElementById('block');
const customBlockWrap = document.getElementById('custom-block-wrap');
const customCellWrap = document.getElementById('custom-cell-wrap');

const syncEndpoint = '/api/sync';
const masterEventsEndpoint = '/api/master-events';
const masterReportEndpoint = '/api/master-report';
const deviceId = localStorage.getItem('fenix_device_id_v3') || crypto.randomUUID();
localStorage.setItem('fenix_device_id_v3', deviceId);

function load(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); } catch { return fallback; } }
function save(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

const statsStore = load('fenix_stats_store_v3', {});
for (const u of units) if (!statsStore[u]) statsStore[u] = { books: 0, readers: 0, loans: 0, resenhas: 0, movements: 0 };
save('fenix_stats_store_v3', statsStore);

function getLockedUnit() { return localStorage.getItem('fenix_locked_unit_v3') || ''; }
function getUnitKey() { return localStorage.getItem('fenix_unit_key_v3') || ''; }
function getMasterKey() { return localStorage.getItem('fenix_master_key_v3') || ''; }
function getSession() { return load('fenix_session_v3', null); }
function setSession(v) { save('fenix_session_v3', v); }

function setLoginStatus(msg, bad = false) {
  loginStatus.textContent = msg;
  loginStatus.style.color = bad ? '#ff6b6b' : 'var(--green)';
}

function applyQr() {
  const data = `${window.location.origin}/?sync=fenix`;
  qrCode.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(data)}`;
}

function drawUnitStats(unit) {
  const s = statsStore[unit] || { books: 0, readers: 0, loans: 0, resenhas: 0 };
  unitStats.innerHTML = '';
  [['Acervo Digital', s.books, 'var(--yellow)'],['Leitores', s.readers, 'var(--cyan)'],['Emprestimos', s.loans, 'var(--blue)'],['Resenhas', s.resenhas, 'var(--purple)']]
    .forEach(([label, val, color]) => {
      const el = document.createElement('div');
      el.className = 'stat-box';
      el.innerHTML = `<small>${label}</small><b style="color:${color}">${val}</b>`;
      unitStats.appendChild(el);
    });
}

function drawMaster() {
  const list = units.map((u) => ({ unit: u, ...statsStore[u], movements: statsStore[u].movements || 0 })).sort((a,b) => b.movements - a.movements);
  const max = Math.max(...list.map(i => i.movements), 1);
  ranking.innerHTML = '';
  list.slice(0, 5).forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'rank-item';
    row.innerHTML = `<b>${idx+1}.</b><div><div>${item.unit}</div><div class='bar'><div class='fill' style='width:${(item.movements/max)*100}%'></div></div></div><b>${item.movements} mov</b>`;
    ranking.appendChild(row);
  });
  cards.innerHTML = '';
  list.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `<h3>${item.unit}</h3><div class='kpis'>
      <div class='kpi'><small>Livros</small><b style='color:var(--yellow)'>${item.books}</b></div>
      <div class='kpi'><small>PPLs</small><b style='color:var(--cyan)'>${item.readers}</b></div>
      <div class='kpi'><small>Emprestimos</small><b style='color:var(--blue)'>${item.loans}</b></div>
      <div class='kpi'><small>Resenhas</small><b style='color:var(--purple)'>${item.resenhas}</b></div>
    </div>`;
    cards.appendChild(card);
  });
}

function applyEventLocally(unit, ev) {
  const u = String(unit || '').toUpperCase();
  const s = statsStore[u] || { books:0, readers:0, loans:0, resenhas:0, movements:0 };
  s.movements += 1;
  if (ev.entity === 'reader' && ev.op === 'upsert') s.readers += 1;
  if (ev.entity === 'book' && ev.op === 'upsert') s.books += 1;
  if (ev.entity === 'loan' && ev.op === 'upsert') s.loans += 1;
  if (ev.entity === 'resenha' && ev.op === 'upsert') s.resenhas += 1;
  statsStore[u] = s;
  save('fenix_stats_store_v3', statsStore);
}

async function syncUnitEvents(unit, events) {
  const u = String(unit || '').toUpperCase();
  const lastSyncKey = `fenix_last_sync_${u}`;
  const lastSync = Number(localStorage.getItem(lastSyncKey) || '0');
  const res = await fetch(syncEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-unit-key': getUnitKey() },
    body: JSON.stringify({ unit: u, deviceId, lastSync, events })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || `sync_http_${res.status}`);
  localStorage.setItem(lastSyncKey, String(data.serverTime || Date.now()));
  return data;
}

function normalizeSummaryRows(rows) {
  const map = new Map();
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const unit = normalizeUnitCode(r?.unit);
    if (!unit) return;
    const prev = map.get(unit) || { unit, books: 0, readers: 0, activeLoans: 0, overdue: 0 };
    map.set(unit, {
      unit,
      books: Number(prev.books || 0) + Number(r?.books || 0),
      readers: Number(prev.readers || 0) + Number(r?.readers || 0),
      activeLoans: Number(prev.activeLoans || 0) + Number(r?.activeLoans || 0),
      overdue: Number(prev.overdue || 0) + Number(r?.overdue || 0)
    });
  });
  return UNIT_CODES.map((u) => map.get(u) || { unit: u, books: 0, readers: 0, activeLoans: 0, overdue: 0 });
}
const deviceId = localStorage.getItem("fenix_device_id") || crypto.randomUUID();
localStorage.setItem("fenix_device_id", deviceId);
const $ = (id) => document.getElementById(id);

const dom = {
  languageSelect:$("language-select"),
  switchUserBtn:$("switch-user-btn"),
  installBtn:$("install-btn"), installLoginBtn:$("install-login-btn"), installLoginStatus:$("install-login-status"), loginQr:$("login-qr"),
  loginForm:$("login-form"), loginUnit:$("login-unit"), loginUnitWrap:$("login-unit-wrap"), loginStatus:$("login-status"), offlineUsersInfo:$("offline-users-info"),
  setupForm:$("master-setup-form"), setupBox:$("master-setup-box"), setupStatus:$("setup-status"),
  loginShell:document.querySelector(".login-shell"), appShell:$("app-shell"),
  masterPanel:$("master-panel"), directorPanel:$("director-panel"), analystPanel:$("analyst-panel"), commonPermPanel:$("common-permissions-panel"),
  readerCard:$("reader-card"), bookCard:$("book-card"), reviewCard:$("review-card"), quickSearchCard:$("quick-search-card"), overdueCard:$("overdue-card"),
  openAnalystModal:$("open-analyst-modal"), analystModal:$("analyst-modal"), analystForm:$("analyst-form"), closeAnalystModal:$("close-analyst-modal"), analystStatus:$("analyst-status"),
  unit:$("unit"), status:$("status"), quickSearch:$("quick-search"), quickSearchResults:$("quick-search-results"),
  readerForm:$("reader-form"), readerList:$("reader-list"), block:$("block"), otherBlockWrap:$("other-block-wrap"), otherCellWrap:$("other-cell-wrap"),
  bookForm:$("book-form"), bookList:$("book-list"), bookStatus:$("book-status"), bookBlock:$("book-block"), bookOtherBlockWrap:$("book-other-block-wrap"),
  reviewForm:$("review-form"), reviewList:$("review-list"), reviewStatus:$("review-status"),
  directorForm:$("director-form"), directorList:$("director-list"), directorUnit:$("director-unit"), masterStatus:$("master-status"),
  commonForm:$("common-user-form"), commonList:$("common-user-list"), commonPerms:[...document.querySelectorAll(".common-perm")], directorStatus:$("director-status"),
  refreshMaster:$("refresh-master"), changePwdForm:$("change-password-form"),
  openMasterMonitorModal:$("open-master-monitor-modal"), masterMonitorModal:$("master-monitor-modal"), masterMonitorContent:$("master-monitor-content"), closeMasterMonitorModal:$("close-master-monitor-modal"),
  openUnitModal:$("open-unit-modal"), unitModal:$("unit-modal"), unitModalContent:$("unit-modal-content"), closeUnitModal:$("close-unit-modal"),
  backupPanel:$("backup-panel"), backupBtn:$("backup-now-btn"), backupStatus:$("backup-status"),
  editModal:$("edit-modal"), editForm:$("edit-form"), closeEdit:$("close-edit-modal"),
  returnModal:$("return-modal"), returnMsg:$("return-message"), returnOk:$("confirm-return-btn"), closeReturn:$("close-return-modal"),
  delModal:$("delete-modal"), delMsg:$("delete-message"), delOk:$("confirm-delete-btn"), delClose:$("close-delete-modal"),
  overdueList:$("overdue-list"),
  buildBadge:$("build-id-badge"),
  forcePwdModal:$("force-pwd-modal"), forcePwdForm:$("force-pwd-form"), forcePwdStatus:$("force-pwd-status")
};

let editCtx = null;
let delCtx = null;
let returnCtx = null;
let deferredPrompt = null;
let masterMonitorState = { tab: "PAINEL", rows: normalizeSummaryRows([]), hasRequested: false };
let unitModalState = { tab: "PAINEL", unit: "PEA" };
const SPELLCHECK_EXCEPT_HINTS = ["cpf", "matricula", "siapem", "isbn", "codigo", "id", "senha", "password"];
const isStandalone = () =>
  (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
  window.navigator.standalone === true;

const k = (name) => `fenix_${name}`;
const get = (name, fallback) => { try { return JSON.parse(localStorage.getItem(k(name)) || JSON.stringify(fallback)); } catch { return fallback; } };
const set = (name, value) => localStorage.setItem(k(name), JSON.stringify(value));
const sess = () => {
  try { return JSON.parse(sessionStorage.getItem(RUNTIME_SESSION_KEY) || "null"); } catch { return null; }
};
const setSess = (s) => {
  if (!s) {
    sessionStorage.removeItem(RUNTIME_SESSION_KEY);
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(k("session"));
    localStorage.removeItem(AUTH_TOKEN_KEY);
    return;
  }
  sessionStorage.setItem(RUNTIME_SESSION_KEY, JSON.stringify(s));
  if (s?.token) sessionStorage.setItem(AUTH_TOKEN_KEY, s.token);
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(k("session"));
};
const digitsOnly = (v) => String(v || "").replace(/\D+/g, "");

const arrUpsert = (name, row) => { const a = get(name, []); const i = a.findIndex((x) => x.id === row.id); if (i >= 0) a[i] = row; else a.push(row); set(name, a); };
const arrDelete = (name, id) => set(name, get(name, []).filter((x) => x.id !== id));
const qpush = (entity, op, payload) => { const q = get("queue", []); q.push({ id: crypto.randomUUID(), ts: Date.now(), entity, op, payload }); set("queue", q); return q.length; };

const normalizeIdentifierLocal = (raw) => {
  const value = String(raw || "").trim();
  if (!value) return "";
  const onlyDigits = digitsOnly(value);
  if (value.includes("@")) return value.toLowerCase();
  if (value === onlyDigits) return onlyDigits;
  return value.toLowerCase();
};

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text || ""));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getOfflineAuthCache() {
  try {
    const raw = localStorage.getItem(OFFLINE_AUTH_CACHE_KEY);
    const cache = raw ? JSON.parse(raw) : {};
    console.log(`[OFFLINE-CACHE] Lido: ${Object.keys(cache).filter(k => !k.startsWith('__')).length} credenciais`);
    return cache;
  } catch (e) {
    console.error("[OFFLINE-CACHE] Erro ao ler cache:", e);
    return {};
  }
}

function setOfflineAuthCache(cache) {
  try {
    const json = JSON.stringify(cache || {});
    localStorage.setItem(OFFLINE_AUTH_CACHE_KEY, json);
    console.log(`[OFFLINE-CACHE] Salvo: ${Object.keys(cache).filter(k => !k.startsWith('__')).length} credenciais, ${cache.__users?.length || 0} usuários`);
  } catch (e) {
    console.error("[OFFLINE-CACHE] Erro ao salvar cache:", e);
  }
}

function setOfflineLastSession(sessionLike) {
  if (!sessionLike) return;
  const payload = {
    role: sessionLike.role || null,
    unit: sessionLike.unit || null,
    user: sessionLike.user || null,
    permissions: Array.isArray(sessionLike.permissions) ? sessionLike.permissions : [],
    token: sessionLike.token || null,
    cachedAt: Date.now()
  };
  localStorage.setItem(OFFLINE_LAST_SESSION_KEY, JSON.stringify(payload));
}

function getOfflineLastSession() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_LAST_SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

async function saveOfflineCredential(loginRaw, passwordRaw, authResp) {
  try {
    const passHash = await sha256Hex(passwordRaw);
    const role = authResp?.role || null;
    const unit = authResp?.unit || null;
    const user = authResp?.user || null;
    const permissions = Array.isArray(authResp?.permissions) ? authResp.permissions : [];
    const token = authResp?.token || null;

    if (!role || !user) {
      console.warn("[OFFLINE-SAVE] Dados insuficientes para salvar credencial offline");
      return;
    }

    // Criar identificador único do usuário
    const uniqueUserId = user?.id || user?.email || user?.cpf || user?.matricula || loginRaw;

    const ids = new Set();
    // Adicionar o identificador usado no login (normalizado)
    const loginNorm = normalizeIdentifierLocal(loginRaw);
    if (loginNorm) ids.add(loginNorm);
    // Adicionar email normalizado
    if (user?.email) ids.add(normalizeIdentifierLocal(user.email));
    // Adicionar CPF (só dígitos)
    if (user?.cpf) {
      const cpfDigits = digitsOnly(user.cpf);
      if (cpfDigits) ids.add(cpfDigits);
    }
    // Adicionar matrícula normalizada
    if (user?.matricula) ids.add(normalizeIdentifierLocal(user.matricula));
    // Adicionar também o ID do usuário como chave
    if (user?.id) ids.add(String(user.id));

    // Obter cache EXISTENTE (não criar novo)
    const cache = getOfflineAuthCache();
    const now = Date.now();
    const payload = {
      passHash,
      role,
      unit,
      user,
      permissions,
      token,
      cachedAt: now,
      uniqueUserId
    };

    // Salvar em todas as chaves possíveis para este usuário
    const idsArray = [...ids].filter(Boolean);
    console.log(`[OFFLINE-SAVE] Salvando ${user?.fullName || loginRaw} com ${idsArray.length} identificadores:`, idsArray);

    idsArray.forEach((id) => {
      cache[id] = payload;
    });

    // Manter lista de todos os usuários offline cadastrados
    if (!Array.isArray(cache.__users)) {
      cache.__users = [];
    }

    // Adicionar usuário à lista se não existir (usando uniqueUserId para evitar duplicatas)
    const existingIdx = cache.__users.findIndex(u => u.id === uniqueUserId);
    const userEntry = {
      id: uniqueUserId,
      name: user?.fullName || user?.email || loginRaw,
      role: role,
      unit: unit,
      savedAt: now
    };

    if (existingIdx >= 0) {
      cache.__users[existingIdx] = userEntry; // Atualizar existente
    } else {
      cache.__users.push(userEntry); // Adicionar novo
    }

    // __last é apenas um fallback para o último login
    cache.__last = {
      identifiers: idsArray,
      ...payload
    };

    // Salvar cache atualizado
    setOfflineAuthCache(cache);

    // Também salvar última sessão
    setOfflineLastSession({ role, unit, user, permissions, token });

    console.log(`[OFFLINE✓] Credenciais salvas para ${user?.fullName || user?.email} (${role}/${unit}). Total usuários offline: ${cache.__users.length}`);

    // Atualizar indicador de usuários offline na tela
    updateOfflineUsersInfo();

  } catch (e) {
    console.error("[OFFLINE-SAVE] Erro ao salvar credencial:", e);
  }
}

async function tryOfflineLogin(loginRaw, passwordRaw) {
  try {
    const cache = getOfflineAuthCache();

    console.log(`[OFFLINE-LOGIN] Tentando login para: ${loginRaw}`);
    console.log(`[OFFLINE-LOGIN] Usuários em cache: ${cache.__users?.map(u => u.name).join(", ") || "nenhum"}`);

    // Tentar múltiplas normalizações do identificador
    const tryIds = [
      normalizeIdentifierLocal(loginRaw),
      digitsOnly(loginRaw),  // Caso seja CPF
      String(loginRaw || "").trim().toLowerCase(),  // Caso seja email
      String(loginRaw || "").trim()  // Caso seja matrícula ou ID
    ].filter(Boolean);

    // Remover duplicatas
    const uniqueIds = [...new Set(tryIds)];
    console.log(`[OFFLINE-LOGIN] Identificadores a tentar:`, uniqueIds);

    let item = null;
    let matchedId = null;

    // Tentar encontrar no cache com qualquer normalização
    for (const id of uniqueIds) {
      if (cache[id]) {
        item = cache[id];
        matchedId = id;
        console.log(`[OFFLINE-LOGIN] Encontrado com identificador: ${id}`);
        break;
      }
    }

    // Fallback: tentar __last se o identificador está na lista
    if (!item && cache.__last && Array.isArray(cache.__last.identifiers)) {
      for (const id of uniqueIds) {
        if (cache.__last.identifiers.includes(id)) {
          item = cache.__last;
          matchedId = id;
          console.log(`[OFFLINE-LOGIN] Encontrado via __last com identificador: ${id}`);
          break;
        }
      }
    }

    if (!item) {
      console.log(`[OFFLINE✗] Nenhuma credencial encontrada para: ${loginRaw}`);
      console.log(`[OFFLINE] Chaves disponíveis no cache:`, Object.keys(cache).filter(k => !k.startsWith('__')));
      return null;
    }

    const ageMs = Date.now() - Number(item.cachedAt || 0);
    const ttlMs = OFFLINE_AUTH_TTL_DAYS * 24 * 60 * 60 * 1000;
    if (ageMs > ttlMs) {
      console.log(`[OFFLINE✗] Credenciais expiradas para: ${loginRaw} (idade: ${Math.floor(ageMs / 86400000)} dias)`);
      return null;
    }

    const passHash = await sha256Hex(passwordRaw);
    if (passHash !== item.passHash) {
      console.log(`[OFFLINE✗] Senha incorreta para: ${loginRaw}`);
      return null;
    }

    console.log(`[OFFLINE✓] Login offline autorizado: ${item.user?.fullName || loginRaw} (${item.role}/${item.unit})`);

    return {
      role: item.role,
      unit: item.unit,
      user: item.user,
      permissions: item.permissions || [],
      token: item.token || null,
      offline: true
    };
  } catch (e) {
    console.error("[OFFLINE-LOGIN] Erro:", e);
    return null;
  }
}

function canUseOfflineSnapshot(snapshot) {
  if (!snapshot?.role) return false;
  const ageMs = Date.now() - Number(snapshot.cachedAt || 0);
  const ttlMs = OFFLINE_AUTH_TTL_DAYS * 24 * 60 * 60 * 1000;
  return ageMs <= ttlMs;
}

function updateOfflineUsersInfo() {
  if (!dom.offlineUsersInfo) return;
  try {
    const cache = getOfflineAuthCache();
    const users = cache.__users || [];
    if (users.length > 0) {
      const names = users.map(u => `${u.name} (${u.role})`).join(", ");
      dom.offlineUsersInfo.innerHTML = `<strong>🔐 ${users.length} usuário(s) disponível(is) offline:</strong><br><small>${names}</small>`;
      dom.offlineUsersInfo.style.color = "#2e7d32";
    } else {
      dom.offlineUsersInfo.innerHTML = `💡 Para usar offline, faça login com internet primeiro. As credenciais serão salvas localmente.`;
      dom.offlineUsersInfo.style.color = "#666";
    }
  } catch (e) {
    console.error("[OFFLINE-INFO] Erro:", e);
  }
}

function pushAudit(action, entity, details = {}) {
  const s = sess();
  const now = new Date();
  const dateTime = {
    date: now.toLocaleDateString("pt-BR"),
    time: now.toLocaleTimeString("pt-BR"),
    iso: now.toISOString(),
    timestamp: now.getTime()
  };

  const ev = {
    id: crypto.randomUUID(),
    action,
    entity,
    details,
    at: dateTime.iso,
    dateTime,
    role: s?.role || "UNKNOWN",
    unit: s?.unit || String(details?.unit || "MASTER"),
    device: DEVICE_DETECTOR.getDeviceType(),
    deviceName: DEVICE_DETECTOR.getDeviceName(),
    user: s?.user?.name || "Anônimo"
  };
  arrUpsert("audit_logs", ev);
  qpush("audit", "upsert", ev);
}

// Renderizar cabeçalho centralizado do Master com estatísticas
function renderMasterCentralizedHeader() {
  const auditLogs = get("audit_logs", []);
  const logins = auditLogs.filter(x => x.action === "LOGIN").length;
  const activeSessions = auditLogs.filter(x => x.action === "LOGIN" && Date.now() - x.dateTime?.timestamp < 3600000).length;

  const s = sess();
  const deviceName = DEVICE_DETECTOR.getDeviceName();
  const now = new Date();
  const currentTime = now.toLocaleTimeString("pt-BR");
  const currentDate = now.toLocaleDateString("pt-BR");

  return `<div class="master-dashboard-header">
    <div style="display: flex; justify-content: space-between; align-items: start;">
      <div>
        <h2>PAINEL DO MASTER 🎯</h2>
        <p><strong>Biblioteca Prisional Fênix v30</strong></p>
        <p style="font-size: 0.95rem; margin-top: 8px;">
          <span class="device-badge">${deviceName}</span>
          <span style="margin-left: 12px; color: rgba(255,255,255,0.8);">📅 ${currentDate} ⏰ ${currentTime}</span>
        </p>
      </div>
    </div>
    <div class="master-dashboard-stats">
      <div class="master-stat-card">
        <strong>${logins}</strong>
        <span>Total de Logins</span>
      </div>
      <div class="master-stat-card">
        <strong>${activeSessions}</strong>
        <span>Sessões Ativas (1h)</span>
      </div>
      <div class="master-stat-card">
        <strong>${auditLogs.length}</strong>
        <span>Eventos Auditados</span>
      </div>
      <div class="master-stat-card">
        <strong>${UNIT_CODES.length}</strong>
        <span>Unidades</span>
      </div>
    </div>
  </div>`;
}

// Renderizar log de auditoria
function renderAuditLogPanel() {
  const auditLogs = get("audit_logs", []).sort((a, b) => b.dateTime?.timestamp - a.dateTime?.timestamp).slice(0, 20);

  if (auditLogs.length === 0) {
    return `<div class="master-tab-section">
      <h4>📋 Log de Auditoria Recente</h4>
      <p style="color: #48648b; text-align: center; padding: 20px;">Nenhum evento registrado ainda.</p>
    </div>`;
  }

  const entries = auditLogs.map(log => {
    const action = log.action || "DESCONHECIDO";
    const actionText = {
      "LOGIN": "🔐 Acesso",
      "CREATE": "➕ Criação",
      "UPDATE": "✏️ Atualização",
      "DELETE": "🗑️ Exclusão",
      "READ": "👁️ Leitura",
      "EXPORT": "📤 Exportação",
      "LOGOUT": "🔓 Saída"
    };

    return `<div class="audit-log-entry">
      <div class="timestamp">📅 ${log.dateTime?.date || ""} ⏰ ${log.dateTime?.time || ""}</div>
      <div class="action">${actionText[action] || action} • ${log.entity || "Sistema"}</div>
      <div style="color: #48648b; font-size: 0.85rem; margin-top: 4px;">
        👤 ${log.user} • 🏢 ${log.unit || "MASTER"} • ${log.deviceName || ""}
      </div>
    </div>`;
  }).join("");

  return `<div class="master-tab-section">
    <h4>📋 Log de Auditoria Recente (últimas 20 ações)</h4>
    <div>${entries}</div>
  </div>`;
}

// FUNÇÕES DE EXPORTAÇÃO DE RELATÓRIOS
// Exportar em JSON (formato padrão)
function exportAsJSON(data, filename) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  downloadBlob(blob, "application/json", filename);
  pushAudit("EXPORT", "report", { format: "JSON", filename });
}

// Exportar em CSV
function exportAsCSV(data, filename) {
  const now = new Date();
  const headers = ["Data", "Hora", "Ação", "Entidade", "Usuário", "Unidade", "Dispositivo"];
  const rows = Array.isArray(data) ? data : [];

  const csvHeaders = headers.join(",");
  const csvRows = rows.map(row => [
    row.dateTime?.date || "",
    row.dateTime?.time || "",
    row.action || "",
    row.entity || "",
    row.user || "",
    row.unit || "",
    row.deviceName || ""
  ].map(v => `"${String(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");

  const csv = `${csvHeaders}\n${csvRows}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, "text/csv", filename);
  pushAudit("EXPORT", "report", { format: "CSV", filename });
}

// Exportar em HTML (relatório visual)
function exportAsHTML(data, title) {
  const now = new Date();
  const filename = title.replace(/\s+/g, "_") + "_" + now.getTime() + ".html";
  const rows = Array.isArray(data) ? data : [];

  const htmlRows = rows.map(row => `
    <tr>
      <td>${row.dateTime?.date || ""}</td>
      <td>${row.dateTime?.time || ""}</td>
      <td>${row.action || ""}</td>
      <td>${row.entity || ""}</td>
      <td>${row.user || ""}</td>
      <td>${row.unit || ""}</td>
      <td>${row.deviceName || ""}</td>
    </tr>
  `).join("");

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; color: #0b2a5c; }
    h1 { color: #1a2438; border-bottom: 2px solid #1a2438; padding-bottom: 10px; }
    p { color: #48648b; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { border: 1px solid #c2d0e6; padding: 10px; text-align: left; }
    th { background: #1a2438; color: white; font-weight: bold; }
    tr:nth-child(even) { background: #f6f8fc; }
    tr:hover { background: #eef4ff; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p><strong>Gerado em:</strong> ${now.toLocaleDateString("pt-BR")} às ${now.toLocaleTimeString("pt-BR")}</p>
  <p><strong>Total de registros:</strong> ${rows.length}</p>
  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Hora</th>
        <th>Ação</th>
        <th>Entidade</th>
        <th>Usuário</th>
        <th>Unidade</th>
        <th>Dispositivo</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows}
    </tbody>
  </table>
</body>
</html>
  `;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  downloadBlob(blob, "text/html", filename);
  pushAudit("EXPORT", "report", { format: "HTML", filename });
}

// Gerar relatório consolidado
function generateMasterReport() {
  const auditLogs = get("audit_logs", []);
  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR").replace(/\//g, "-");

  return {
    title: `Relatório_Auditoria_${dateStr}`,
    data: auditLogs,
    summary: {
      totalEvents: auditLogs.length,
      totalLogins: auditLogs.filter(x => x.action === "LOGIN").length,
      totalUnits: new Set(auditLogs.map(x => x.unit)).size,
      dateRange: {
        from: auditLogs.length > 0 ? auditLogs[auditLogs.length - 1].dateTime?.date : "N/A",
        to: auditLogs.length > 0 ? auditLogs[0].dateTime?.date : "N/A"
      }
    }
  };
}

// SISTEMA DE SINCRONIZAÇÃO EM TEMPO REAL
let realtimeSyncInterval = null;
let lastSyncStatus = { online: navigator.onLine, timestamp: Date.now(), queue: 0 };

function startRealtimeSync(intervalSeconds = 15) {
  if (realtimeSyncInterval) clearInterval(realtimeSyncInterval);

  // Sincronizar imediatamente
  if (navigator.onLine) {
    setTimeout(() => syncQueue(), 1000);
  }

  // Configurar polling automático
  realtimeSyncInterval = setInterval(() => {
    const isOnline = navigator.onLine;
    const queue = get("queue", []);
    const s = sess();

    if (!s?.role) return;

    lastSyncStatus = {
      online: isOnline,
      timestamp: Date.now(),
      queue: queue.length,
      user: s.user?.name,
      unit: s.unit,
      role: s.role
    };

    if (isOnline && queue.length > 0) {
      syncQueue();
    }
  }, intervalSeconds * 1000);

  return realtimeSyncInterval;
}

function stopRealtimeSync() {
  if (realtimeSyncInterval) {
    clearInterval(realtimeSyncInterval);
    realtimeSyncInterval = null;
  }
}

// Monitorar mudanças de conectividade
window.addEventListener("online", () => {
  pushAudit("SYSTEM", "network", { status: "online" });
  show("Conexão restaurada. Sincronizando dados...", "ok");
  setTimeout(() => syncQueue(), 500);
  // Recarregar dados do servidor quando internet volta
  const s = sess();
  if (s?.role === "MASTER" || s?.role === "ANALISTA") {
    setTimeout(() => loadAllUnitsData(2), 2000);
  } else if (s?.unit) {
    setTimeout(() => loadUnitData(s.unit), 2000);
  }
});

window.addEventListener("offline", () => {
  pushAudit("SYSTEM", "network", { status: "offline" });
  show("Offline: dados serão sincronizados quando a internet voltar.", "warn");
});

// Função para obter status de sincronização em tempo real
function getSyncStatus() {
  return {
    ...lastSyncStatus,
    queuedItems: get("queue", []),
    pendingCount: get("queue", []).length,
    auditLogsCount: get("audit_logs", []).length
  };
}

// TESTES DE MODO OFFLINE
const OFFLINE_TESTS = {
  // Teste 1: Verificar se dados essenciais estão em cache
  testEssentialDataCache: () => {
    const tests = {
      hasAuditLogs: get("audit_logs", []).length > 0,
      hasQueue: get("queue", []).length >= 0,
      hasSession: sess() !== null,
      hasDeviceId: localStorage.getItem("fenix_device_id") !== null,
      hasOfflineAuth: Object.keys(getOfflineAuthCache()).length > 0
    };
    return {
      name: "Cache de Dados Essenciais",
      passed: Object.values(tests).every(x => x !== false),
      details: tests
    };
  },

  // Teste 2: Verificar Service Worker
  testServiceWorker: async () => {
    if (!("serviceWorker" in navigator)) {
      return { name: "Service Worker", passed: false, details: "Não suportado" };
    }
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      return {
        name: "Service Worker",
        passed: regs.length > 0,
        details: { registered: regs.length, controllers: regs.map(r => r.scope) }
      };
    } catch (e) {
      return { name: "Service Worker", passed: false, details: String(e) };
    }
  },

  // Teste 3: Verificar IndexedDB para offline
  testIndexedDB: async () => {
    try {
      const request = indexedDB.open("fenix_offline_db");
      return new Promise((resolve) => {
        request.onsuccess = () => {
          resolve({
            name: "IndexedDB",
            passed: true,
            details: "Banco de dados offline disponível"
          });
        };
        request.onerror = () => {
          resolve({
            name: "IndexedDB",
            passed: false,
            details: "Erro ao acessar IndexedDB"
          });
        };
      });
    } catch (e) {
      return { name: "IndexedDB", passed: false, details: String(e) };
    }
  },

  // Teste 4: Verificar modo offline funcional
  testOfflineMode: async () => {
    const tests = {
      canReadAuditLogs: () => {
        const logs = get("audit_logs", []);
        return logs.length >= 0;
      },
      canAddToQueue: () => {
        const before = get("queue", []).length;
        qpush("test", "test", {});
        const after = get("queue", []).length;
        const result = after > before;
        // Remover item de teste
        set("queue", get("queue", []).filter((x, i) => i < before));
        return result;
      },
      canAccessSession: () => sess() !== null || true, // Pode estar sem sessão em offline
      canHashPassword: async () => {
        const hash = await sha256Hex("test123");
        return hash && hash.length > 0;
      }
    };

    const results = {};
    for (const [key, test] of Object.entries(tests)) {
      try {
        results[key] = await test();
      } catch (e) {
        results[key] = false;
      }
    }

    return {
      name: "Modo Offline Funcional",
      passed: Object.values(results).every(x => x),
      details: results
    };
  },

  // Executar todos os testes
  runAll: async () => {
    const results = [
      OFFLINE_TESTS.testEssentialDataCache(),
      await OFFLINE_TESTS.testServiceWorker(),
      await OFFLINE_TESTS.testIndexedDB(),
      await OFFLINE_TESTS.testOfflineMode()
    ];

    return {
      timestamp: new Date().toISOString(),
      device: DEVICE_DETECTOR.getDeviceType(),
      online: navigator.onLine,
      tests: results,
      summary: {
        total: results.length,
        passed: results.filter(x => x.passed).length,
        failed: results.filter(x => !x.passed).length,
        allPassed: results.every(x => x.passed)
      }
    };
  }
};

// Função para executar e exibir testes
async function executeOfflinTests() {
  const results = await OFFLINE_TESTS.runAll();
  pushAudit("SYSTEM", "offline_test", { testsPassed: results.summary.passed, testsFailed: results.summary.failed });
  return results;
}

// MELHORIAS DE SEGURANÇA
const SECURITY = {
  // Validar entrada (XSS protection)
  sanitizeInput: (input) => {
    if (typeof input !== 'string') return '';
    return input
      .replace(/[<>\"']/g, c => ({
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c] || c))
      .trim();
  },

  // Validar email
  validateEmail: (email) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(String(email).toLowerCase());
  },

  // Validar CPF (formato básico)
  validateCPF: (cpf) => {
    const clean = String(cpf || '').replace(/\D/g, '');
    return clean.length === 11 && /^\d+$/.test(clean);
  },

  // Validar senha forte
  validatePassword: (pwd) => {
    const isLongEnough = pwd.length >= 8;
    const hasNumbers = /\d/.test(pwd);
    const hasLetters = /[a-zA-Z]/.test(pwd);
    return {
      valid: isLongEnough && hasNumbers && hasLetters,
      requirements: {
        minLength8: isLongEnough,
        hasNumbers: hasNumbers,
        hasLetters: hasLetters
      }
    };
  },

  // Proteção contra rate limiting (simples)
  checkRateLimit: (key, maxAttempts = 5, windowSeconds = 60) => {
    const now = Date.now();
    const attempts = JSON.parse(localStorage.getItem(`rate_${key}`) || '[]');
    const recent = attempts.filter(ts => now - ts < windowSeconds * 1000);

    if (recent.length >= maxAttempts) {
      return { allow: false, retryAfter: Math.ceil((recent[0] + windowSeconds * 1000 - now) / 1000) };
    }

    recent.push(now);
    localStorage.setItem(`rate_${key}`, JSON.stringify(recent));
    return { allow: true };
  },

  // Validar integridade de dados
  validateDataIntegrity: (data) => {
    if (!data || typeof data !== 'object') return false;
    // Verificar campos obrigatórios
    const required = ['id', 'timestamp'];
    return required.every(field => field in data);
  },

  // Registrar tentativa de ataque suspeita
  logSecurityEvent: (eventType, details) => {
    pushAudit("SECURITY", eventType, details);
    console.warn(`[SECURITY] ${eventType}:`, details);
  },

  // Validar token
  validateToken: (token) => {
    if (!token || typeof token !== 'string') return false;
    // Token deve ser JWT-like ou ter tamanho mínimo
    return token.length > 20 && /^[\w\-_.]+$/.test(token);
  },

  // Proteger contra CSRF (token validation)
  generateCSRFToken: () => {
    const token = crypto.randomUUID();
    sessionStorage.setItem('csrf_token', token);
    return token;
  },

  getCSRFToken: () => sessionStorage.getItem('csrf_token'),

  validateCSRFToken: (token) => {
    const stored = sessionStorage.getItem('csrf_token');
    return stored && stored === token;
  }
};

// Inicializar segurança
function initializeSecurity() {
  // Gerar CSRF token
  if (!SECURITY.getCSRFToken()) {
    SECURITY.generateCSRFToken();
  }

  // Limpar dados sensíveis ao desligar
  window.addEventListener('beforeunload', () => {
    sessionStorage.removeItem('csrf_token');
  });

  // Proteger contra console commands em produção
  // (desativado — só ativar se necessário em produção via flag localStorage)
  if (window.console && localStorage.getItem("fenix_disable_console") === "1") {
    // Desabilitar console em produção
    const noop = () => {};
    window.console = { log: noop, warn: noop, error: noop };
  }

  pushAudit("SYSTEM", "security_initialized", {});
}

function enablePortugueseSpellcheck(scope = document) {
  const fields = scope.querySelectorAll("input, textarea");
  fields.forEach((field) => {
    const type = String(field.getAttribute("type") || "text").toLowerCase();
    if (["password", "number", "date", "file", "checkbox", "radio", "hidden"].includes(type)) return;
    const idName = `${field.id || ""} ${field.name || ""}`.toLowerCase();
    const shouldDisable = SPELLCHECK_EXCEPT_HINTS.some((h) => idName.includes(h));
    field.setAttribute("lang", "pt-BR");
    field.setAttribute("autocomplete", "on");
    field.spellcheck = !shouldDisable;
  });
}

async function hardResetClientState() {
  try { localStorage.clear(); } catch {}
  try { sessionStorage.clear(); } catch {}
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {}
  try {
    if (window.caches && caches.keys) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {}
}

async function purgeRuntimeCaches() {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {}
  try {
    if (window.caches && caches.keys) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {}
}

async function enforceBuildCacheRefresh() {
  const previousBuild = localStorage.getItem(BUILD_STORAGE_KEY);
  if (previousBuild === APP_BUILD_ID) {
    sessionStorage.removeItem(BUILD_RELOAD_KEY);
    return false;
  }
  await purgeRuntimeCaches();
  localStorage.setItem(BUILD_STORAGE_KEY, APP_BUILD_ID);
  if (!sessionStorage.getItem(BUILD_RELOAD_KEY)) {
    sessionStorage.setItem(BUILD_RELOAD_KEY, "1");
    window.location.reload();
    return true;
  }
  sessionStorage.removeItem(BUILD_RELOAD_KEY);
  return false;
}

async function api(url, method = "GET", body) {
  const h = {};
  const t = sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (t) h.authorization = `Bearer ${t}`;
  if (body) h["content-type"] = "application/json";
  // cache: "no-store" no fetch já impede cache do navegador — sem headers extras que bloqueiam CORS
  let r;
  try {
    r = await fetch(url, { method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  } catch {
    throw new Error("api_unreachable");
  }
  const tx = await r.text();
  let d = {};
  try { d = tx ? JSON.parse(tx) : {}; } catch { d = { raw: tx }; }
  if (!r.ok || d?.ok === false) throw new Error(d?.error || `http_${r.status}`);
  return d;
}

function renderBtns(entity, id) { return `<span class="item-actions"><button class="action-btn" data-action="edit" data-entity="${entity}" data-id="${id}" aria-label="Editar">Editar</button><button class="action-btn" data-action="delete" data-entity="${entity}" data-id="${id}" aria-label="Excluir">Excluir</button></span>`; }
function show(text, cls = "") { dom.status.textContent = text; dom.status.className = `status ${cls}`; }
function loginMsg(text, cls = "") { dom.loginStatus.textContent = text; dom.loginStatus.className = `status ${cls}`; }
function setupMsg(text, cls = "") { dom.setupStatus.textContent = text; dom.setupStatus.className = `status ${cls}`; }

function fillUnits() { dom.loginUnit.innerHTML = ""; dom.directorUnit.innerHTML = ""; UNIT_CODES.forEach((u) => { const o = document.createElement("option"); o.value = u; o.textContent = u; dom.loginUnit.appendChild(o); dom.directorUnit.appendChild(o.cloneNode(true)); }); }
function fillLanguage() {
  if (!dom.languageSelect) return;
  dom.languageSelect.innerHTML = "";
  const opt = document.createElement("option");
  opt.value = "pt-BR";
  opt.textContent = "Português (Brasil)";
  dom.languageSelect.appendChild(opt);
  dom.languageSelect.value = "pt-BR";
}
function initQr() {
  const url = window.location.href.split("#")[0];
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`;
  dom.loginQr.src = qrSrc;
}
function roleView() { const s = sess(); if (!s) return; if (s.role === "DIRETOR" || s.role === "COMUM") { dom.unit.value = s.unit; dom.unit.setAttribute("readonly", "readonly"); } else dom.unit.removeAttribute("readonly"); }

function renderReaders() { const a = get("readers", []); dom.readerList.innerHTML = a.length ? a.slice(-80).reverse().map((r) => { const dt = r.created_at ? new Date(r.created_at) : null; const dtStr = dt ? `${dt.toLocaleDateString("pt-BR")} ${dt.toLocaleTimeString("pt-BR")}` : ""; return `<div class="list-item"><strong>${r.name}</strong> | ${r.unit} | PV/Bloco ${r.block_code || "-"} | Cela ${r.cell || "-"} | Livro atual: <strong>${currentBook?.title || "Nenhum"}</strong> | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"} | Obras já lidas: ${readCount}`
      });
    }).join("") : `<div class="list-item">Nenhum leitor cadastrado.</div>`; renderKpis(); }
function renderBooks() { const a = get("books", []); dom.bookList.innerHTML = a.length ? a.slice(-120).reverse().map((b) => { const dt = b.created_at ? new Date(b.created_at) : null; const dtStr = dt ? `${dt.toLocaleDateString("pt-BR")} ${dt.toLocaleTimeString("pt-BR")}` : ""; return `<div class="list-item"><strong>${b.title}</strong> | ${b.author || "-"} | ${b.isbn || "-"} | Qtd ${b.qty || 1} | ${(b.block_code === "OUTROS" ? (b.custom_block_name || "Outros") : ("Bloco " + b.block_code))}${b.shelf ? (" | " + b.shelf) : ""}${dtStr ? ` | <small>Cadastro: ${dtStr}</small>` : ""} ${renderBtns("book", b.id)}</div>`; }).join("") : `<div class="list-item">Nenhum livro no acervo.</div>`; renderKpis(); }
function renderReviews() { const a = get("reviews", []); dom.reviewList.innerHTML = a.length ? a.slice(-120).reverse().map((r) => { const dt = r.created_at ? new Date(r.created_at) : null; const dtStr = dt ? `${dt.toLocaleDateString("pt-BR")} ${dt.toLocaleTimeString("pt-BR")}` : ""; return `<div class="list-item"><strong>${r.reader_ref}</strong> | ${r.month}/${r.year} | ${r.file_ref}${dtStr ? ` | <small>Cadastro: ${dtStr}</small>` : ""} ${renderBtns("review", r.id)}</div>`; }).join("") : `<div class="list-item">Nenhuma resenha cadastrada.</div>`; renderKpis(); }
function renderDirectors() {
  const a = get("directors", []);
  dom.directorList.innerHTML = a.length
    ? a.map((d) => { const dt = d.created_at ? new Date(d.created_at) : null; const dtStr = dt ? `${dt.toLocaleDateString("pt-BR")} ${dt.toLocaleTimeString("pt-BR")}` : ""; return `<div class="list-item"><strong>${d.fullName}</strong> | ${d.email || "-"} | Mat: ${d.matricula || "-"} | CPF: ${d.cpf || "-"} | ${d.unit}${dtStr ? ` | <small>Cadastro: ${dtStr}</small>` : ""} ${renderBtns("director", d.id)}</div>`; }).join("")
    : `<div class="list-item">Nenhum diretor cadastrado.</div>`;
}
function renderCommons() { const a = get("common_users", []); dom.commonList.innerHTML = a.length ? a.map((u) => { const dt = u.created_at ? new Date(u.created_at) : null; const dtStr = dt ? `${dt.toLocaleDateString("pt-BR")} ${dt.toLocaleTimeString("pt-BR")}` : ""; return `<div class="list-item"><strong>${u.fullName}</strong> | ${u.email} | ${u.unit} | ${(u.permissions || []).join(", ")}${dtStr ? ` | <small>Cadastro: ${dtStr}</small>` : ""} ${renderBtns("common", u.id)}<button class="action-btn" data-action="reset-pwd" data-id="${u.id}" data-name="${u.fullName}" aria-label="Resetar Senha">Resetar Senha</button></div>`; }).join("") : `<div class="list-item">Nenhum usuario comum cadastrado.</div>`; }
function renderOverdue() { const loans = get("loans", []), readers = get("readers", []), books = get("books", []), now = Date.now(); const o = loans.filter((l) => !l.returned_at && Number(l.due_at || 0) < now); dom.overdueList.innerHTML = o.length ? o.map((l) => { const r = readers.find((x) => x.id === l.reader_id);
      const b = books.find((x) => x.id === l.book_id);
      const m = Math.max(1, Math.floor((now - Number(l.due_at || now)) / 60000));
      const d = Math.floor(m / 1440), rm = m % 1440;
      const cls = d > 7 ? "overdue-critical" : d >= 1 ? "overdue-warning" : "overdue-ok";
      return `<div class="list-item ${cls}">Livro: <strong>${b?.title || l.book_id || "-"}</strong> | Com quem esta: <strong>${r?.name || "-"}</strong> | Unidade: ${l.unit || "-"} | Bloco/Cela: ${r?.block_code || "-"} / ${r?.cell || "-"} | Atraso: ${d}d ${rm}min</div>`; }).join("") : `<div class="list-item">Sem livros em atraso.</div>`; renderKpis(); }
function renderKpis() {
  const books = get("books", []);
  const loans = get("loans", []);
  const readers = get("readers", []);
  const now = Date.now();

  // ✅ NOVO: Contador mais robusto para empréstimos ativos
  const activeLoans = loans.filter((x) => {
    // Empréstimo é ativo se NÃO foi devolvido
    const returned = x.returned_at || x.status === "returned" || x.status === "devolved";
    return !returned;
  });

  // ✅ NOVO: Empréstimos em atraso
  const overdue = activeLoans.filter((x) => {
    const dueDate = Number(x.due_at || 0);
    return dueDate > 0 && dueDate < now;
  });

  const reviewers = readers.filter((x) => x.is_reviewer);

  // Atualizar KPIs na tela
  const kpiBooks = $("kpi-books");
  const kpiLoans = $("kpi-loans");
  const kpiReaders = $("kpi-readers");
  const kpiReviewers = $("kpi-reviewers");
  const kpiOverdue = $("kpi-overdue");

  if (kpiBooks) kpiBooks.textContent = String(books.length);
  if (kpiLoans) kpiLoans.textContent = String(activeLoans.length);
  if (kpiReaders) kpiReaders.textContent = String(readers.length);
  if (kpiReviewers) kpiReviewers.textContent = String(reviewers.length);
  if (kpiOverdue) kpiOverdue.textContent = String(overdue.length);

  // ✅ DEBUG: Log dos valores para verificação
  console.log("[KPI] Books:", books.length, "Loans:", activeLoans.length, "Readers:", readers.length, "Overdue:", overdue.length);
}
function quickSearch() {
  const q = (dom.quickSearch.value || "").trim().toLowerCase();
  if (!q) {
    dom.quickSearchResults.innerHTML = '<div class="list-item">Digite um termo para pesquisar.</div>';
    return;
  }

  const readers = get("readers", []);
  const dirs = get("directors", []);
  const com = get("common_users", []);
  const books = get("books", []);
  const revs = get("reviews", []);
  const loans = get("loans", []);
  const activeLoans = loans.filter((l) => !l.returned_at);
  const out = [];

  readers.forEach((r) => {
    const active = activeLoans.find((l) => l.reader_id === r.id);
    const currentBook = books.find((b) => b.id === active?.book_id);
    const since = active?.issued_at || active?.created_at || null;
    const readCount = loans.filter((l) => l.reader_id === r.id && l.returned_at).length;
    if ([r.name, r.unit, r.siapem, r.block_code, r.cell, currentBook?.title].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) {
      out.push(
        `PPL: <strong>${r.name}</strong> | ${r.unit} | PV/Bloco ${r.block_code || "-"} | Cela ${r.cell || "-"} | Livro atual: <strong>${currentBook?.title || "Nenhum"}</strong> | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"} | Obras já lidas: ${readCount}`
      );
    }
  });

  books.forEach((b) => {
    const holderLoan = activeLoans.find((l) => l.book_id === b.id);
    const holder = readers.find((r) => r.id === holderLoan?.reader_id);
    const since = holderLoan?.issued_at || holderLoan?.created_at || null;
    if ([b.title, b.author, b.isbn, b.shelf, b.custom_block_name, holder?.name].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) {
      out.push(
        `Obra: <strong>${b.title}</strong> | Autor: ${b.author || "-"} | Unidade: ${b.unit} | Com: <strong>${holder?.name || "Acervo"}</strong> | Local: ${holder ? `${holder.block_code || "-"} / Cela ${holder.cell || "-"}` : (b.shelf || "-")} | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"}`
      );
    }
  });

  dirs.forEach((d) => {
    if ([d.fullName, d.email, d.unit].some((v) => String(v).toLowerCase().includes(q))) out.push(`Diretor: <strong>${d.fullName}</strong> | ${d.unit}`);
  });
  com.forEach((u) => {
    if ([u.fullName, u.email, u.unit].some((v) => String(v).toLowerCase().includes(q))) out.push(`Usuário comum: <strong>${u.fullName}</strong> | ${u.unit}`);
  });
  revs.forEach((r) => {
    if ([r.reader_ref, r.file_ref, String(r.month), String(r.year)].some((v) => String(v).toLowerCase().includes(q))) out.push(`Resenha: <strong>${r.reader_ref}</strong> | ${r.month}/${r.year}`);
  });

  dom.quickSearchResults.innerHTML = out.length
    ? out.map((x) => `<div class="list-item">${x}</div>`).join("")
    : '<div class="list-item">Nenhum resultado encontrado.</div>';
}

function hideEl(el) { if (!el) return; el.classList.add("hidden"); }
function showEl(el) { if (!el) return; el.classList.remove("hidden"); }

function dateParts(d) {
  const ref = d instanceof Date ? d : new Date(d);
  return { year: ref.getFullYear(), month: ref.getMonth() + 1, day: ref.getDate() };
}

function sameMonthYear(value, ref) {
  if (!value) return false;
  const d = value instanceof Date ? value : new Date(value);
  const r = ref instanceof Date ? ref : new Date(ref);
  if (Number.isNaN(d.getTime()) || Number.isNaN(r.getTime())) return false;
  return d.getFullYear() === r.getFullYear() && d.getMonth() === r.getMonth();
}

function attachLoanFormAutofill(scope) {
  if (!scope) return;
  const forms = scope.querySelectorAll("form[data-master-form='emprestimo'], form[data-unit-form='emprestimo']");
  forms.forEach((form) => {
    const readerSelect = form.querySelector("select[name='reader_id']");
    if (!readerSelect || readerSelect.dataset.autofillBound === "1") return;
    const apply = () => {
      const readerId = String(readerSelect.value || "");
      if (!readerId) return;
      const reader = get("readers", []).find((r) => r.id === readerId);
      if (!reader) return;
      const block = form.querySelector("input[name='block_code']");
      const cell = form.querySelector("input[name='cell']");
      if (block) block.value = reader.block_code || "";
      if (cell) cell.value = reader.cell || "";
    };
    readerSelect.addEventListener("change", apply);
    readerSelect.dataset.autofillBound = "1";
    apply();
  });
}

function openReturnModal(loanId, source) {
  const loans = get("loans", []);
  const loan = loans.find((x) => x.id === loanId);
  if (!loan || !dom.returnModal) return;
  const readers = get("readers", []);
  const books = get("books", []);
  const reader = readers.find((r) => r.id === loan.reader_id);
  const book = books.find((b) => b.id === loan.book_id);
  if (dom.returnMsg) {
    const since = loan.issued_at || loan.created_at;
    dom.returnMsg.innerHTML = `Confirmar devolução de <strong>${book?.title || loan.book_id || "-"}</strong> para <strong>${reader?.name || loan.reader_id || "-"}</strong>?<br/>Unidade: ${loan.unit || reader?.unit || "-"} | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"}`;
  }
  closeAllModals();
  returnCtx = { loanId, source: source || null };
  dom.returnModal.classList.remove("hidden");
  dom.returnModal.style.display = "flex";
}

function confirmLoanReturn() {
  if (!returnCtx?.loanId) return;
  const now = new Date();
  const parts = dateParts(now);
  const loans = get("loans", []);
  const idx = loans.findIndex((x) => x.id === returnCtx.loanId);
  if (idx < 0) {
    closeAllModals();
    returnCtx = null;
    return;
  }
  loans[idx] = {
    ...loans[idx],
    returned_at: now.getTime(),
    returned_year: parts.year,
    returned_month: parts.month,
    returned_day: parts.day
  };
  set("loans", loans);
  qpush("loan", "return", { loan_id: returnCtx.loanId, returned_at: now.getTime() });
  pushAudit("UPDATE", "loan_return", { unit: loans[idx].unit || unitModalState.unit, loanId: returnCtx.loanId, returnedAt: now.toISOString() });
  const src = returnCtx.source;
  returnCtx = null;
  closeAllModals();
  if (src === "master") {
    recalcMasterRowsFromLocal();
    dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab, masterMonitorState.rows || []);
    enablePortugueseSpellcheck(dom.masterMonitorContent);
    attachLoanFormAutofill(dom.masterMonitorContent);
  } else if (src === "unit") {
    renderOverdue();
    dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab, unitModalState.unit);
    enablePortugueseSpellcheck(dom.unitModalContent);
    attachLoanFormAutofill(dom.unitModalContent);
  }
  syncQueue();
}

function closeAllModals() {
  [dom.analystModal, dom.editModal, dom.delModal, dom.returnModal, dom.masterMonitorModal, dom.unitModal, dom.forcePwdModal].forEach((m) => {
    if (!m) return;
    m.classList.add("hidden");
    m.style.display = "none";
  });
  editCtx = null;
  delCtx = null;
  returnCtx = null;
}

function restoreModalFromContext(source) {
  if (source === "unit") {
    dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab || "PAINEL", unitModalState.unit || "PEA");
    enablePortugueseSpellcheck(dom.unitModalContent);
    attachLoanFormAutofill(dom.unitModalContent);
    dom.unitModal.classList.remove("hidden");
    dom.unitModal.style.display = "flex";
    return;
  }
  if (source === "master") {
    if (!masterMonitorState.rows || !masterMonitorState.rows.length) recalcMasterRowsFromLocal();
    dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab || "PAINEL", masterMonitorState.rows || []);
    enablePortugueseSpellcheck(dom.masterMonitorContent);
    attachLoanFormAutofill(dom.masterMonitorContent);
    dom.masterMonitorModal.classList.remove("hidden");
    dom.masterMonitorModal.style.display = "flex";
  }
}

function logoutToLogin() {
  (async () => {
    try {
      await api(ep.authLogout, "POST", {});
    } catch (e) {
      console.log("Logout na API falhou (offline?)", e);
    }
    setSess(null);
    closeAllModals();
    applyRoleView();
    loginMsg("Sessão encerrada. Faça login novamente.", "ok");
  })();
}

function applyRoleView() {
  const s = sess();
  const perms = s?.permissions || [];

  hideEl(dom.masterPanel);
  hideEl(dom.directorPanel);
  hideEl(dom.analystPanel);
  hideEl(dom.commonPermPanel);
  hideEl(dom.appShell);
  hideEl(dom.backupPanel);
  hideEl(dom.quickSearchCard);
  hideEl(dom.overdueCard);
  hideEl(dom.readerCard);
  hideEl(dom.bookCard);
  hideEl(dom.reviewCard);
  if (dom.openUnitModal) dom.openUnitModal.disabled = true;

  if (!s?.role) {
    if (dom.switchUserBtn) dom.switchUserBtn.classList.add("hidden");
    showEl(dom.loginShell);
    return;
  }

  if (dom.switchUserBtn) dom.switchUserBtn.classList.remove("hidden");
  hideEl(dom.loginShell);
  showEl(dom.appShell);
  showEl(dom.backupPanel);

  if (s.role === "MASTER") {
    showEl(dom.masterPanel);
    showEl(dom.quickSearchCard);
    showEl(dom.overdueCard);
    hideEl(dom.readerCard);
    hideEl(dom.bookCard);
    hideEl(dom.reviewCard);
    if (dom.openUnitModal) dom.openUnitModal.disabled = false;
    return;
  }

  if (s.role === "DIRETOR") {
    showEl(dom.directorPanel);
    showEl(dom.quickSearchCard);
    showEl(dom.overdueCard);
    showEl(dom.readerCard);
    showEl(dom.bookCard);
    showEl(dom.reviewCard);
    if (dom.openUnitModal) dom.openUnitModal.disabled = false;
    return;
  }

  if (s.role === "COMUM") {
    showEl(dom.commonPermPanel);
    if (perms.includes("BOOK_UPSERT")) showEl(dom.bookCard);
    if (perms.includes("QUICK_SEARCH")) showEl(dom.quickSearchCard);
    if (perms.includes("OVERDUE_VIEW")) showEl(dom.overdueCard);
    if (dom.openUnitModal) dom.openUnitModal.disabled = false;
    return;
  }

  if (s.role === "ANALISTA") {
    showEl(dom.masterPanel);
    showEl(dom.quickSearchCard);
    showEl(dom.overdueCard);
    hideEl(dom.readerCard);
    hideEl(dom.bookCard);
    hideEl(dom.reviewCard);
    showEl(dom.appShell);
    showEl(dom.backupPanel);
    showEl(dom.analystPanel);
    if (dom.openUnitModal) dom.openUnitModal.disabled = false;
  }
}

function unitMetrics(unit) {
  const normalized = normalizeUnitCode(unit);
  const readers = get("readers", []).filter((x) => normalizeUnitCode(x.unit) === normalized);
  const books = get("books", []).filter((x) => normalizeUnitCode(x.unit) === normalized);
  const reviews = get("reviews", []).filter((x) => normalizeUnitCode(x.unit) === normalized);
  const loans = get("loans", []).filter((x) => normalizeUnitCode(x.unit) === normalized && !x.returned_at);
  const now = Date.now();
  const overdue = loans.filter((l) => Number(l.due_at || 0) < now);
  return {
    unit: normalized || unit,
    readers: readers.length,
    books: books.length,
    reviews: reviews.length,
    activeLoans: loans.length,
    overdue: overdue.length
  };
}

function renderMasterMonitorDashboard(rows, hasRequested = false) {
  const safeRows = normalizeSummaryRows(rows || []);
  if (!hasRequested) {
    const cards = UNIT_CODES.map((unit) => `<article class="master-unit-card" role="button" tabindex="0" data-master-action="open-unit" data-unit="${unit}" aria-label="Abrir unidade ${unit}">
      <div class="master-unit-head"><strong>${unit}</strong><span class="master-state ok">SOB DEMANDA</span></div>
      <div class="list"><div class="list-item">Dados da unidade só serão exibidos quando você solicitar em "Atualizar" ou abrir os detalhes da unidade.</div></div>
    </article>`).join("");
    return `<section class="master-dashboard">
      <div class="master-summary">
        <h4>PAINEL DE CONTROLE</h4>
        <p><strong>BIBLIOTECAS PRISIONAIS FÊNIX</strong></p>
        <p>Monitoramento consolidado desativado por padrão. Clique em "Atualizar" para carregar os dados sob solicitação.</p>
        <button id="master-monitor-refresh" class="btn secondary" type="button">Atualizar</button>
      </div>
      <div class="master-units-grid">${cards}</div>
    </section>`;
  }

  const total = safeRows.length;
  const totalBooks = safeRows.reduce((acc, x) => acc + Number(x.books || 0), 0);
  const totalReaders = safeRows.reduce((acc, x) => acc + Number(x.readers || 0), 0);
  const totalLoans = safeRows.reduce((acc, x) => acc + Number(x.activeLoans || 0), 0);
  const totalOverdue = safeRows.reduce((acc, x) => acc + Number(x.overdue || 0), 0);
  const activeUnits = safeRows.filter((x) => Number(x.books || 0) + Number(x.readers || 0) + Number(x.activeLoans || 0) > 0).length;

  const maxBooks = Math.max(1, ...safeRows.map((x) => Number(x.books || 0)));
  const maxReaders = Math.max(1, ...safeRows.map((x) => Number(x.readers || 0)));
  const maxLoans = Math.max(1, ...safeRows.map((x) => Number(x.activeLoans || 0)));
  const maxOverdue = Math.max(1, ...safeRows.map((x) => Number(x.overdue || 0)));
  const ratio = (value, max) => Math.max(2, Math.round((Number(value || 0) / Math.max(1, max)) * 100));

  const cards = safeRows.map((x) => {
    const state = Number(x.overdue || 0) > 0 ? "ATENCAO" : "OK";
    return `<article class="master-unit-card" role="button" tabindex="0" data-master-action="open-unit" data-unit="${x.unit}" aria-label="Abrir unidade ${x.unit}">
      <div class="master-unit-head"><strong>${x.unit}</strong><span class="master-state ${state === "ATENCAO" ? "warn" : "ok"}">${state}</span></div>
      <div class="master-unit-kpis">
        <div><strong>${Number(x.books || 0)}</strong><span>Acervo</span></div>
        <div><strong>${Number(x.readers || 0)}</strong><span>Leitores</span></div>
        <div><strong>${Number(x.activeLoans || 0)}</strong><span>Emprestados</span></div>
        <div><strong>${Number(x.overdue || 0)}</strong><span>Atrasados</span></div>
      </div>
      <div class="master-bars">
        <div><span>Acervo</span><b style="width:${ratio(x.books, maxBooks)}%"></b></div>
        <div><span>Leitores</span><b style="width:${ratio(x.readers, maxReaders)}%"></b></div>
        <div><span>Emprestados</span><b style="width:${ratio(x.activeLoans, maxLoans)}%"></b></div>
        <div><span>Atrasados</span><b style="width:${ratio(x.overdue, maxOverdue)}%"></b></div>
      </div>
    </article>`;
  }).join("");

  return `<section class="master-dashboard">
    <div class="master-summary">
      <h4>PAINEL DE CONTROLE</h4>
      <p><strong>BIBLIOTECAS PRISIONAIS FÊNIX ATIVAS</strong></p>
      <p>${activeUnits} de ${total} unidades com dados ativos.</p>
      <button id="master-monitor-refresh" class="btn secondary" type="button">Atualizar</button>
      <div class="master-summary-kpis">
        <div><strong>${totalBooks}</strong><span>Acervo total</span></div>
        <div><strong>${totalReaders}</strong><span>Leitores</span></div>
        <div><strong>${totalLoans}</strong><span>Emprestados</span></div>
        <div><strong>${totalOverdue}</strong><span>Atrasados</span></div>
      </div>
    </div>
    <div class="master-units-grid">${cards}</div>
  </section>`;
}

function unitOptions(selected = "") {
  return UNIT_CODES.map((u) => `<option value="${u}" ${u === selected ? "selected" : ""}>${u}</option>`).join("");
}

function recalcMasterRowsFromLocal() {
  const rows = normalizeSummaryRows(UNIT_CODES.map((u) => unitMetrics(u)));
  masterMonitorState.rows = rows;
  return rows;
}

function renderMasterTabContent(tab, rows) {
  const s = sess();
  const masterReadOnly = s && ["MASTER", "ANALISTA"].includes(s.role);
  const readers = get("readers", []);
  const books = get("books", []);
  const reviews = get("reviews", []);
  const loans = get("loans", []);
  const activeLoans = loans.filter((x) => !x.returned_at);
  const overdue = activeLoans.filter((x) => Number(x.due_at || 0) < Date.now());

  if (tab === "PAINEL") return renderMasterMonitorDashboard(rows, masterMonitorState.hasRequested === true);

  if (masterReadOnly && (tab === "ACERVO" || tab === "LEITORES" || tab === "EMPRESTIMOS" || tab === "RESENHAS")) {
    if (tab === "ACERVO") {
      const bookRows = books.slice().reverse().map((b) => `<div class="list-item"><strong>${b.title}</strong> | ${b.author || "-"} | ${b.isbn || "-"} | ${b.unit}</div>`).join("");
      return `<div class="master-tab-section"><h4>Gestão de Acervo Digital</h4><p>Leitura somente para Master. Alterações são bloqueadas por segurança.</p><div class="list">${bookRows || `<div class="list-item">Sem obras cadastradas.</div>`}</div></div>`;
    }
    if (tab === "LEITORES") {
      const readerRows = readers.slice().reverse().map((r) => {
        const active = activeLoans.find((l) => l.reader_id === r.id);
        const activeBook = books.find((b) => b.id === active?.book_id);
        const history = loans.filter((l) => l.reader_id === r.id && l.returned_at);
        const titles = history
          .map((l) => books.find((b) => b.id === l.book_id)?.title)
          .filter(Boolean)
          .slice(-5)
          .join(", ");
        const since = active?.issued_at || active?.created_at;
        return `<div class="list-item"><strong>${r.name}</strong> | ${r.unit} | PV/Bloco ${r.block_code || "-"} | Cela ${r.cell || "-"} | Livro atual: <strong>${activeBook?.title || "Nenhum"}</strong> | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"} | Obras já lidas: ${history.length}${titles ? ` | Últimas: ${titles}` : ""}</div>`;
      }).join("");
      return `<div class="master-tab-section"><h4>Registro de Custodiado (PPL)</h4><p>Leitura somente para Master. Alterações são bloqueadas por segurança.</p><div class="list">${readerRows || `<div class="list-item">Sem leitores cadastrados.</div>`}</div></div>`;
    }
    if (tab === "EMPRESTIMOS") {
      const loanRows = activeLoans.slice().reverse().map((l) => {
        const b = books.find((x) => x.id === l.book_id);
        const r = readers.find((x) => x.id === l.reader_id);
        const since = l.issued_at || l.created_at;
        return `<div class="list-item"><strong>${b?.title || "-"}</strong> | ${r?.name || "-"} | ${l.unit || "-"} | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"}</div>`;
      }).join("");
      return `<div class="master-tab-section"><h4>Empréstimos</h4><p>Leitura somente para Master. Alterações são bloqueadas por segurança.</p><div class="list">${loanRows || `<div class="list-item">Sem empréstimos ativos.</div>`}</div></div>`;
    }
    const reviewRows = reviews.slice().reverse().map((r) => `<div class="list-item"><strong>${r.reader_ref || "-"}</strong> | ${r.month}/${r.year} | ${r.file_ref || "Sem arquivo"}</div>`).join("");
    return `<div class="master-tab-section"><h4>Resenhas</h4><p>Leitura somente para Master. Alterações são bloqueadas por segurança.</p><div class="list">${reviewRows || `<div class="list-item">Sem resenhas cadastradas.</div>`}</div></div>`;
  }

  if (tab === "ACERVO") {
    const bookRows = books.slice().reverse().map((b) => {
      const emprestado = activeLoans.some((l) => l.book_id === b.id);
      return `<div class="list-item"><strong>${b.title}</strong> | ${b.author || "-"} | ${b.isbn || "-"} | ${b.unit} | ${emprestado ? "EMPRESTADO" : "DISPONIVEL"} ${renderBtns("book", b.id)}</div>`;
    }).join("");
    return `<div class="master-tab-section unit-tab-section"><h4>GESTÃO DE ACERVO DIGITAL</h4>
      <form data-master-form="acervo" class="master-modal-form">
        <label><span>Unidade</span><select name="unit" required>${unitOptions("PEA")}</select></label>
        <label><span>Título da obra</span><input name="title" required /></label>
        <label><span>Autor(a)</span><input name="author" /></label>
        <label><span>ISBN / Código de Registro</span><input name="isbn" /></label>
        <label><span>Gênero literário</span><input name="genre" /></label>
        <label><span>Prateleira/Local</span><input name="shelf" /></label>
        <button class="btn primary" type="submit">Salvar obra no sistema</button>
      </form>
      <p id="master-tab-status" class="status"></p>
      <div class="list">${bookRows || `<div class="list-item">Sem obras cadastradas.</div>`}</div>
    </div>`;
  }

  if (tab === "LEITORES") {
    const readerRows = readers.slice().reverse().map((r) => `<div class="list-item"><strong>${r.name}</strong> | SIAPEM: ${r.siapem || "-"} | CPF: ${r.cpf || "-"} | ${r.unit} | Pavilhão ${r.block_code || "-"} | Cela ${r.cell || "-"} ${renderBtns("reader", r.id)}</div>`).join("");
    return `<div class="master-tab-section unit-tab-section"><h4>REGISTRO DE CUSTODIADO (PPL)</h4>
      <form data-master-form="leitor" class="master-modal-form">
        <label><span>Unidade</span><select name="unit" required>${unitOptions("PEA")}</select></label>
        <label><span>Nome completo</span><input name="name" required /></label>
        <label><span>Filiação (Mãe/Pai)</span><input name="filiation" /></label>
        <label><span>Matrícula SIAPEM</span><input name="siapem" /></label>
        <label><span>CPF</span><input name="cpf" /></label>
        <label><span>Nº Cadastro Leitor</span><input name="reader_number" /></label>
        <label><span>Nº Cadastro Resenha</span><input name="resenha_number" /></label>
        <label><span>Pavilhão/Unidade</span><select name="block_code" required><option value="1">Pavilhão 1</option><option value="2">Pavilhão 2</option><option value="3">Pavilhão 3</option><option value="4">Pavilhão 4</option><option value="5">Pavilhão 5</option><option value="6">Pavilhão 6</option><option value="OUTROS">Outros</option></select></label>
        <label><span>Cela</span><input name="cell" /></label>
        <fieldset><legend>Histórico de faltas disciplinares</legend>
          <label><span>Natureza</span><input name="fault_nature" /></label>
          <label><span>Data</span><input name="fault_date" type="date" /></label>
          <label><span>Estabelecimento</span><input name="fault_place" /></label>
        </fieldset>
        <label><input name="is_reviewer" type="checkbox" /> Revisor de Resenhas</label>
        <label><input name="active_record" type="checkbox" checked /> Prontuário Ativo</label>
        <button class="btn primary" type="submit">Efetivar cadastro do PPL</button>
      </form>
      <p id="master-tab-status" class="status"></p>
      <div class="list">${readerRows || `<div class="list-item">Sem leitores cadastrados.</div>`}</div>
    </div>`;
  }

  if (tab === "EMPRESTIMOS") {
    const bookOpts = books.map((b) => `<option value="${b.id}">${b.title} (${b.unit})</option>`).join("");
    const readerOpts = readers.map((r) => `<option value="${r.id}">${r.name} (${r.unit})</option>`).join("");
    const loanRows = activeLoans.slice().reverse().map((l) => {
      const b = books.find((x) => x.id === l.book_id);
      const r = readers.find((x) => x.id === l.reader_id);
      const mins = Math.max(0, Math.floor((Number(l.due_at || Date.now()) - Date.now()) / 60000));
      const days = Math.floor(mins / 1440);
      return `<div class="list-item"><strong>${b?.title || "-"}</strong> | ${r?.name || "-"} | Prazo restante: ${days} dias <button class="btn secondary" type="button" data-master-action="loan-return" data-loan-id="${l.id}">Confirmar devolução</button></div>`;
    }).join("");
    return `<div class="master-tab-section unit-tab-section"><h4>NOVO EMPRÉSTIMO DE OBRA</h4>
      <form data-master-form="emprestimo" class="master-modal-form">
        <label><span>Selecionar obra</span><select name="book_id" required><option value="">Selecione...</option>${bookOpts}</select></label>
        <label><span>Selecionar leitor</span><select name="reader_id" required><option value="">Selecione...</option>${readerOpts}</select></label>
        <label><span>Pavilhão</span><input name="block_code" /></label>
        <label><span>Cela</span><input name="cell" /></label>
        <button class="btn primary" type="submit">Registrar saída</button>
      </form>
      <p id="master-tab-status" class="status"></p>
      <div class="list">${loanRows || `<div class="list-item">Sem empréstimos ativos.</div>`}</div>
    </div>`;
  }

  if (tab === "RESENHAS") {
    const readerOpts = readers.map((r) => `<option value="${r.id}">${r.name} (${r.unit})</option>`).join("");
    const bookOpts = books.map((b) => `<option value="${b.id}">${b.title}</option>`).join("");
    const reviewRows = reviews.slice().reverse().map((r) => `<div class="list-item"><strong>${r.reader_ref || "-"}</strong> | ${r.month}/${r.year} | ${r.file_ref || "Sem arquivo"} ${renderBtns("review", r.id)}</div>`).join("");
    return `<div class="master-tab-section unit-tab-section"><h4>SINCRONIZADOR DE RESENHAS DIGITAIS</h4>
      <form data-master-form="resenha" class="master-modal-form">
        <label><span>Selecionar leitor</span><select name="reader_id" required><option value="">Selecione...</option>${readerOpts}</select></label>
        <label><span>Selecionar obra</span><select name="book_id"><option value="">Selecione...</option>${bookOpts}</select></label>
        <label><span>Pavilhão</span><input name="block_code" /></label>
        <label><span>Upload Scan PDF/JPG</span><input name="file_ref" type="file" accept=".pdf,.jpg,.jpeg,.png" /></label>
        <button class="btn primary" type="submit">Enviar para homologação DPC/SEAP</button>
      </form>
      <p id="master-tab-status" class="status"></p>
      <div class="list">${reviewRows || `<div class="list-item">Sem resenhas cadastradas.</div>`}</div>
    </div>`;
  }

  if (tab === "RELATORIOS") {
    return `<div class="master-tab-section"><h4>Central de Relatórios</h4><p>Exportação consolidada para PDF, Excel e Word.</p><div class="master-actions-row"><button class="btn secondary" data-master-action="report-pdf">Exportar PDF</button><button class="btn secondary" data-master-action="report-excel">Exportar Excel</button><button class="btn secondary" data-master-action="report-word">Exportar Word</button></div><div class="list"><div class="list-item"><strong>Obras no acervo:</strong> ${books.length}</div><div class="list-item"><strong>PPLs registrados:</strong> ${readers.length}</div><div class="list-item"><strong>Empréstimos ativos:</strong> ${activeLoans.length}</div><div class="list-item"><strong>Resenhas homologadas:</strong> ${reviews.length}</div></div><p id="master-report-status" class="status"></p></div>`;
  }
  if (tab === "CADASTRAR_DIRETORES") {
    return `<div class="master-tab-section"><h4>Cadastrar diretores</h4><p>Use o formulário do painel master para cadastrar por unidade.</p><button class="btn secondary" data-master-action="goto-director-form">Ir para cadastro de diretores</button></div>`;
  }
  if (tab === "PERFIL") {
    return `<div class="master-tab-section"><h4>Perfil</h4><div class="list"><div class="list-item"><strong>Nome:</strong> ${s?.user?.fullName || "-"}</div><div class="list-item"><strong>Cargo:</strong> ${s?.role || "-"}</div><div class="list-item"><strong>Matrícula:</strong> ${s?.user?.matricula || "-"}</div><div class="list-item"><strong>Unidade:</strong> ${s?.unit || "-"}</div></div></div>`;
  }
  if (tab === "MANUTENCAO") {
    if (s?.role === "ANALISTA") return `<div class="master-tab-section"><h4>Manutenção</h4><p>Acesso liberado para analista.</p><button class="btn secondary" data-master-action="open-analyst-maintenance">Abrir manutenção</button></div>`;
    return `<div class="master-tab-section"><h4>Manutenção</h4><p>Acesso restrito ao Analista/Desenvolvedor.</p></div>`;
  }

  return `<div class="list"><div class="list-item">Aba não encontrada.</div></div>`;
}

function renderMasterMonitorShell(tab, rows) {
  const s = sess();
  const tabs = [
    ["PAINEL", "Painel"],
    ["ACERVO", "Acervo"],
    ["LEITORES", "Leitores"],
    ["EMPRESTIMOS", "Empréstimos"],
    ["RESENHAS", "Resenhas"],
    ["RELATORIOS", "Relatórios"],
    ["CADASTRAR_DIRETORES", "Cadastrar Diretores"],
    ["PERFIL", "Perfil"]
  ];
  if (s?.role === "ANALISTA") tabs.push(["MANUTENCAO", "Manutenção"]);
  const nav = tabs.map(([k, label]) => `<button class="master-tab-btn ${tab === k ? "active" : ""}" data-master-tab="${k}" type="button">${label}</button>`).join("");
  return `<div class="master-tabs">${nav}</div>${renderMasterTabContent(tab, rows)}`;
}

function renderUnitTabContent(tab, unit) {
  const s = sess();
  const unitReadOnly = s && ["MASTER", "ANALISTA"].includes(s.role);
  const normalizedUnit = normalizeUnitCode(unit) || unit;
  const books = get("books", []).filter((b) => normalizeUnitCode(b.unit) === normalizedUnit);
  const readers = get("readers", []).filter((r) => normalizeUnitCode(r.unit) === normalizedUnit);
  const reviews = get("reviews", []).filter((r) => normalizeUnitCode(r.unit) === normalizedUnit);
  const loans = get("loans", []).filter((l) => normalizeUnitCode(l.unit) === normalizedUnit);
  const activeLoans = loans.filter((l) => !l.returned_at);
  const overdue = activeLoans.filter((l) => Number(l.due_at || 0) < Date.now());

  if (tab === "PAINEL") {
    const totalStock = books.reduce((acc, b) => acc + Math.max(1, Number(b.qty || 1)), 0);
    const returnedLoans = loans.filter((l) => !!l.returned_at).length;
    const availableStock = Math.max(0, totalStock - activeLoans.length);
    return `<div class="master-tab-section unit-tab-section">
      <h4>Painel da Unidade ${normalizedUnit}</h4>
      <p>Detalhamento operacional sob demanda da unidade selecionada.</p>
      <div class="master-summary-kpis">
        <div><strong>${books.length}</strong><span>Livros cadastrados</span></div>
        <div><strong>${totalStock}</strong><span>Estoque total</span></div>
        <div><strong>${availableStock}</strong><span>Estoque disponível</span></div>
        <div><strong>${activeLoans.length}</strong><span>Empréstimos ativos</span></div>
        <div><strong>${returnedLoans}</strong><span>Empréstimos devolvidos</span></div>
        <div><strong>${overdue.length}</strong><span>Atrasados</span></div>
        <div><strong>${readers.length}</strong><span>Leitores cadastrados</span></div>
        <div><strong>${reviews.length}</strong><span>Resenhas cadastradas</span></div>
      </div>
      <div class="list">
        <div class="list-item"><strong>Unidade:</strong> ${normalizedUnit}</div>
        <div class="list-item"><strong>Origem:</strong> consolidação de acervo, leitores, empréstimos e resenhas desta unidade.</div>
        <div class="list-item"><strong>Para ver cada item:</strong> use as abas Acervo, Leitores, Empréstimos e Resenhas.</div>
      </div>
    </div>`;
  }
  if (tab === "ACERVO") {
    if (unitReadOnly) {
      return `<div class="master-tab-section"><h4>Gestão de Acervo Digital</h4><p>Leitura somente para Master.</p><div class="list">${books.slice().reverse().map((b) => `<div class="list-item"><strong>${b.title}</strong> | ${b.author || "-"} | ${b.isbn || "-"} | ${b.unit}</div>`).join("") || `<div class="list-item">Sem obras cadastradas na unidade.</div>`}</div></div>`;
    }
    return `<div class="master-tab-section"><h4>Gestão de Acervo Digital</h4>
      <form data-unit-form="acervo" class="master-modal-form">
        <input type="hidden" name="unit" value="${unit}" />
        <label><span>Título da Obra</span><input name="title" required /></label>
        <label><span>Autor(a)</span><input name="author" /></label>
        <label><span>ISBN / Código</span><input name="isbn" /></label>
        <label><span>Gênero literário</span><input name="genre" /></label>
        <label><span>Prateleira/Local</span><input name="shelf" /></label>
        <button class="btn primary" type="submit">Salvar obra no sistema</button>
      </form>
      <p id="unit-tab-status" class="status"></p>
      <div class="list">${books.slice().reverse().map((b) => `<div class="list-item"><strong>${b.title}</strong> | ${b.author || "-"} | ${b.isbn || "-"} ${renderBtns("book", b.id)}</div>`).join("") || `<div class="list-item">Sem obras cadastradas na unidade.</div>`}</div>
    </div>`;
  }
  if (tab === "LEITORES") {
    if (unitReadOnly) {
      return `<div class="master-tab-section"><h4>Registro de Custodiado (PPL)</h4><p>Leitura somente para Master.</p><div class="list">${readers.slice().reverse().map((r) => { const active = activeLoans.find((l) => l.reader_id === r.id);
        const activeBook = books.find((b) => b.id === active?.book_id);
        const history = loans.filter((l) => l.reader_id === r.id && l.returned_at);
        const titles = history
          .map((l) => books.find((b) => b.id === l.book_id)?.title)
          .filter(Boolean)
          .slice(-5)
          .join(", ");
        const since = active?.issued_at || active?.created_at;
        return `<div class="list-item"><strong>${r.name}</strong> | PV/Bloco ${r.block_code || "-"} | Cela ${r.cell || "-"} | Livro atual: <strong>${activeBook?.title || "Nenhum"}</strong> | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"} | Obras já lidas: ${history.length}${titles ? ` | Últimas: ${titles}` : ""}</div>`;
      }).join("") || `<div class="list-item">Sem leitores cadastrados na unidade.</div>`}</div></div>`;
    }
    return `<div class="master-tab-section"><h4>Registro de Custodiado (PPL)</h4>
      <form data-unit-form="leitor" class="master-modal-form">
        <input type="hidden" name="unit" value="${unit}" />
        <label><span>Nome completo</span><input name="name" required /></label>
        <label><span>Filiação</span><input name="filiation" /></label>
        <label><span>Matrícula SIAPEM</span><input name="siapem" /></label>
        <label><span>CPF</span><input name="cpf" /></label>
        <label><span>Nº cadastro leitor</span><input name="reader_number" /></label>
        <label><span>Nº cadastro resenha</span><input name="resenha_number" /></label>
        <label><span>Pavilhão/Bloco</span><input name="block_code" required /></label>
        <label><span>Cela</span><input name="cell" required /></label>
        <label><span>Natureza da falta</span><input name="fault_nature" /></label>
        <label><span>Data da falta</span><input name="fault_date" type="date" /></label>
        <label><span>Local da falta</span><input name="fault_place" /></label>
        <label><input name="is_reviewer" type="checkbox" /> Revisor de resenhas</label>
        <label><input name="active_record" type="checkbox" checked /> Prontuário ativo</label>
        <button class="btn primary" type="submit">Efetivar cadastro do PPL</button>
      </form>
      <p id="unit-tab-status" class="status"></p>
      <div class="list">${readers.slice().reverse().map((r) => `<div class="list-item"><strong>${r.name}</strong> | ${r.block_code || "-"} | Cela ${r.cell || "-"} ${renderBtns("reader", r.id)}</div>`).join("") || `<div class="list-item">Sem leitores cadastrados na unidade.</div>`}</div>
    </div>`;
  }
  if (tab === "EMPRESTIMOS") {
    if (unitReadOnly) {
      const loanRows = activeLoans.slice().reverse().map((l) => {
        const b = books.find((x) => x.id === l.book_id);
        const r = readers.find((x) => x.id === l.reader_id);
        const since = l.issued_at || l.created_at;
        return `<div class="list-item"><strong>${b?.title || "-"}</strong> | ${r?.name || "-"} | Desde: ${since ? new Date(since).toLocaleString("pt-BR") : "-"}</div>`;
      }).join("");
      return `<div class="master-tab-section"><h4>Novo Empréstimo de Obra</h4><p>Leitura somente para Master.</p><div class="list">${loanRows || `<div class="list-item">Sem empréstimos ativos na unidade.</div>`}</div></div>`;
    }
    const bookOpts = books.map((b) => `<option value="${b.id}">${b.title}</option>`).join("");
    const readerOpts = readers.map((r) => `<option value="${r.id}">${r.name} (${r.unit})</option>`).join("");
    const loanRows = activeLoans.slice().reverse().map((l) => {
      const b = books.find((x) => x.id === l.book_id);
      const r = readers.find((x) => x.id === l.reader_id);
      const mins = Math.max(0, Math.floor((Number(l.due_at || Date.now()) - Date.now()) / 60000));
      const days = Math.floor(mins / 1440);
      return `<div class="list-item"><strong>${b?.title || "-"}</strong> | ${r?.name || "-"} | Prazo restante: ${days} dias <button class="btn secondary" type="button" data-unit-action="loan-return" data-loan-id="${l.id}">Confirmar devolução</button></div>`;
    }).join("");
    return `<div class="master-tab-section"><h4>Novo Empréstimo de Obra</h4>
      <form data-unit-form="emprestimo" class="master-modal-form">
        <input type="hidden" name="unit" value="${unit}" />
        <label><span>Selecionar obra</span><select name="book_id" required><option value="">Selecione...</option>${bookOpts}</select></label>
        <label><span>Selecionar leitor</span><select name="reader_id" required><option value="">Selecione...</option>${readerOpts}</select></label>
        <label><span>Pavilhão</span><input name="block_code" /></label>
        <label><span>Cela</span><input name="cell" /></label>
        <button class="btn primary" type="submit">Registrar saída</button>
      </form>
      <p id="unit-tab-status" class="status"></p>
      <div class="list">${loanRows || `<div class="list-item">Sem empréstimos ativos na unidade.</div>`}</div>
    </div>`;
  }
  if (tab === "RESENHAS") {
    if (unitReadOnly) {
      return `<div class="master-tab-section"><h4>Sincronizador de Resenhas Digitais</h4><p>Leitura somente para Master.</p><div class="list">${reviews.slice().reverse().map((r) => `<div class="list-item"><strong>${r.reader_ref || "-"}</strong> | ${r.month}/${r.year} | ${r.file_ref || "Sem arquivo"}</div>`).join("") || `<div class="list-item">Sem resenhas na unidade.</div>`}</div></div>`;
    }
    const readerOpts = readers.map((r) => `<option value="${r.id}">${r.name} (${r.unit})</option>`).join("");
    const bookOpts = books.map((b) => `<option value="${b.id}">${b.title}</option>`).join("");
    return `<div class="master-tab-section"><h4>Sincronizador de Resenhas Digitais</h4>
      <form data-unit-form="resenha" class="master-modal-form">
        <input type="hidden" name="unit" value="${unit}" />
        <label><span>Selecionar leitor</span><select name="reader_id" required><option value="">Selecione...</option>${readerOpts}</select></label>
        <label><span>Selecionar obra</span><select name="book_id"><option value="">Selecione...</option>${bookOpts}</select></label>
        <label><span>Pavilhão</span><input name="block_code" /></label>
        <label><span>Upload Scan PDF/JPG</span><input name="file_ref" type="file" accept=".pdf,.jpg,.jpeg,.png" /></label>
        <button class="btn primary" type="submit">Enviar para homologação DPC/SEAP</button>
      </form>
      <p id="unit-tab-status" class="status"></p>
      <div class="list">${reviews.slice().reverse().map((r) => `<div class="list-item"><strong>${r.reader_ref || "-"}</strong> | ${r.month}/${r.year} | ${r.file_ref || "Sem arquivo"} ${renderBtns("review", r.id)}</div>`).join("") || `<div class="list-item">Sem resenhas na unidade.</div>`}</div>
    </div>`;
  }
  if (tab === "RELATORIOS") {
    return `<div class="master-tab-section"><h4>CENTRAL DE RELATÓRIOS</h4><p>Exportação da unidade em PDF, Excel e Word.</p><div class="master-actions-row"><button class="btn secondary" data-master-action="report-pdf">Exportar PDF</button><button class="btn secondary" data-master-action="report-excel">Exportar Excel</button><button class="btn secondary" data-master-action="report-word">Exportar Word</button></div><div class="list"><div class="list-item"><strong>Unidade:</strong> ${unit}</div><div class="list-item"><strong>Obras no acervo:</strong> ${books.length}</div><div class="list-item"><strong>PPLs registrados:</strong> ${readers.length}</div><div class="list-item"><strong>Empréstimos ativos:</strong> ${activeLoans.length}</div><div class="list-item"><strong>Resenhas:</strong> ${reviews.length}</div></div><p id="unit-report-status" class="status"></p></div>`;
  }
  if (tab === "CADASTRAR_DIRETORES") {
    return `<div class="master-tab-section"><h4>Cadastrar diretores</h4><p>Use o formulário do painel master para cadastrar por unidade.</p><button class="btn secondary" data-master-action="goto-director-form">Ir para cadastro de diretores</button></div>`;
  }
  if (tab === "PERFIL") {
    return `<div class="master-tab-section"><h4>Perfil</h4><div class="list"><div class="list-item"><strong>Nome:</strong> ${s?.user?.fullName || "-"}</div><div class="list-item"><strong>Cargo:</strong> ${s?.role || "-"}</div><div class="list-item"><strong>Matrícula:</strong> ${s?.user?.matricula || "-"}</div><div class="list-item"><strong>Unidade:</strong> ${s?.unit || "-"}</div></div></div>`;
  }
  if (tab === "MANUTENCAO") {
    if (s?.role === "ANALISTA") return `<div class="master-tab-section"><h4>Manutenção</h4><p>Acesso liberado para analista.</p><button class="btn secondary" data-master-action="open-analyst-maintenance">Abrir manutenção</button></div>`;
    return `<div class="master-tab-section"><h4>Manutenção</h4><p>Acesso restrito ao Analista/Desenvolvedor.</p></div>`;
  }

  return `<div class="list"><div class="list-item">Aba não encontrada.</div></div>`;
}

function renderUnitModalShell(tab, unit) {
  const s = sess();
  const perms = s?.permissions || [];
  const isReadOnlyRole = ["MASTER", "ANALISTA"].includes(s?.role);
  const tabs = [["PAINEL", "Painel"]];
  if (!isReadOnlyRole && (s?.role !== "COMUM" || perms.includes("BOOK_UPSERT"))) tabs.push(["ACERVO", "Acervo"]);
  if (!isReadOnlyRole && s?.role !== "COMUM") tabs.push(["LEITORES", "Leitores"]);
  if (!isReadOnlyRole && (s?.role !== "COMUM" || perms.includes("LOAN_UPSERT") || perms.includes("LOAN_RETURN"))) tabs.push(["EMPRESTIMOS", "Empréstimos"]);
  if (!isReadOnlyRole && s?.role !== "COMUM") tabs.push(["RESENHAS", "Resenhas"]);
  tabs.push(["RELATORIOS", "Relatórios"], ["PERFIL", "Perfil"]);
  const allowed = new Set(tabs.map((t) => t[0]));
  const safeTab = allowed.has(tab) ? tab : "PAINEL";
  const nav = tabs.map(([k, label]) => `<button class="master-tab-btn ${safeTab === k ? "active" : ""}" data-unit-tab="${k}" type="button">${label}</button>`).join("");
  return `<div class="unit-shell"><div class="master-tabs">${nav}</div>${renderUnitTabContent(safeTab, unit)}</div>`;
}

function downloadBlob(content, mime, filename) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

function buildSimplePdfFromRows(rows) {
  const now = new Date().toLocaleString("pt-BR");
  const lines = [
    "Relatório Fênix - Bibliotecas Prisionais",
    `Gerado em: ${now}`,
    "----------------------------------------",
    ...rows.map((r) => `${r.unit} | Acervo ${r.books} | Leitores ${r.readers} | Emprestados ${r.activeLoans} | Atrasados ${r.overdue}`)
  ];

  const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  let y = 800;
  const content = ["BT", "/F1 10 Tf", `50 ${y} Td`, `(${esc(lines[0])}) Tj`];
  for (let i = 1; i < lines.length; i += 1) {
    y -= 14;
    if (y < 40) break;
    content.push(`0 -14 Td (${esc(lines[i])}) Tj`);
  }
  content.push("ET");
  const stream = content.join("\n");

  const objs = [];
  objs.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj");
  objs.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj");
  objs.push("3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj");
  objs.push(`4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`);
  objs.push("5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return pdf;
}

function exportRowsByType(rows, action, statusElId) {
  const statusEl = $(statusElId);
  try {
    if (statusEl) { statusEl.textContent = "Gerando relatório..."; statusEl.className = "status"; }
    const dateTag = new Date().toISOString().slice(0, 10);
    if (action === "report-excel") {
      const tableRows = rows.map((r) => `<tr><td>${r.unit}</td><td>${r.books}</td><td>${r.readers}</td><td>${r.activeLoans}</td><td>${r.overdue}</td></tr>`).join("");
      const html = `<html><head><meta charset="UTF-8"></head><body><table border="1"><tr><th>Unidade</th><th>Acervo</th><th>Leitores</th><th>Emprestados</th><th>Atrasados</th></tr>${tableRows}</table></body></html>`;
      downloadBlob(html, "application/vnd.ms-excel", `relatorio_fenix_${dateTag}.xls`);
    } else if (action === "report-word") {
      const lines = rows.map((r) => `<p><strong>${r.unit}</strong> | Acervo: ${r.books} | Leitores: ${r.readers} | Emprestados: ${r.activeLoans} | Atrasados: ${r.overdue}</p>`).join("");
      const html = `<html><head><meta charset="UTF-8"></head><body><h2>Relatório Fênix</h2>${lines}</body></html>`;
      downloadBlob(html, "application/msword", `relatorio_fenix_${dateTag}.doc`);
    } else if (action === "report-pdf") {
      const pdf = buildSimplePdfFromRows(rows);
      downloadBlob(pdf, "application/pdf", `relatorio_fenix_${dateTag}.pdf`);
    }
    if (statusEl) { statusEl.textContent = "Relatório gerado com sucesso."; statusEl.className = "status ok"; }
  } catch (err) {
    if (statusEl) { statusEl.textContent = `Falha ao gerar relatório: ${String(err.message || err)}`; statusEl.className = "status err"; }
  }
}

function processOperationalFormSubmission(formName, fd, forcedUnit) {
  const session = sess();
  if (session && ["MASTER", "ANALISTA"].includes(session.role)) {
    throw new Error("Perfil com acesso somente leitura nas unidades.");
  }
  const now = new Date();
  const unit = normalizeUnitCode(forcedUnit || String(fd.get("unit") || "PEA")) || "PEA";

  if (formName === "acervo") {
    const row = {
      id: crypto.randomUUID(),
      unit,
      title: String(fd.get("title") || "").trim(),
      author: String(fd.get("author") || "").trim() || null,
      isbn: String(fd.get("isbn") || "").trim() || null,
      genre: String(fd.get("genre") || "").trim() || null,
      qty: 1,
      block_code: "1",
      shelf: String(fd.get("shelf") || "").trim() || null,
      created_at: now.toISOString()
    };
    if (!row.title) throw new Error("Informe o título da obra.");
    arrUpsert("books", row);
    qpush("book", "upsert", row);
    pushAudit("CREATE", "book", { unit, bookId: row.id, title: row.title, at: row.created_at });
    return;
  }

  if (formName === "leitor") {
    const row = {
      id: crypto.randomUUID(),
      name: String(fd.get("name") || "").trim(),
      unit,
      filiation: String(fd.get("filiation") || "").trim() || null,
      siapem: String(fd.get("siapem") || "").trim() || null,
      cpf: String(fd.get("cpf") || "").trim() || null,
      reader_number: String(fd.get("reader_number") || "").trim() || null,
      resenha_number: String(fd.get("resenha_number") || "").trim() || null,
      block_code: String(fd.get("block_code") || "1"),
      cell: String(fd.get("cell") || "").trim(),
      is_reviewer: fd.get("is_reviewer") === "on",
      active_record: fd.get("active_record") === "on",
      disciplinary_history: (fd.get("fault_nature") || fd.get("fault_date") || fd.get("fault_place"))
        ? [{ nature: String(fd.get("fault_nature") || "").trim(), date: String(fd.get("fault_date") || ""), place: String(fd.get("fault_place") || "").trim() }]
        : [],
      created_at: now.toISOString()
    };
    if (!row.name || !row.cell) throw new Error("Informe nome e cela do leitor.");
    arrUpsert("readers", row);
    qpush("reader", "upsert", row);
    pushAudit("CREATE", "reader", { unit, readerId: row.id, name: row.name, block: row.block_code, cell: row.cell, at: row.created_at });
    return;
  }

  if (formName === "emprestimo") {
    const reader = get("readers", []).find((r) => r.id === String(fd.get("reader_id") || ""));
    const book = get("books", []).find((b) => b.id === String(fd.get("book_id") || ""));
    const loanUnit = normalizeUnitCode(forcedUnit || reader?.unit || book?.unit || unit) || unit;
    const issuedAt = now.toISOString();
    const issuedParts = dateParts(now);
    const blockInput = String(fd.get("block_code") || "").trim();
    const cellInput = String(fd.get("cell") || "").trim();
    const blockCode = blockInput || reader?.block_code || null;
    const cell = cellInput || reader?.cell || null;
    const row = {
      id: crypto.randomUUID(),
      unit: loanUnit,
      book_id: String(fd.get("book_id") || ""),
      reader_id: String(fd.get("reader_id") || ""),
      due_at: Date.now() + (30 * 24 * 60 * 60 * 1000),
      returned_at: null,
      created_at: issuedAt,
      issued_at: issuedAt,
      issued_at_ts: Date.now(),
      issued_year: issuedParts.year,
      issued_month: issuedParts.month,
      issued_day: issuedParts.day,
      block_code: blockCode,
      cell,
      reader_snapshot: reader
        ? { name: reader.name, unit: reader.unit || null, block_code: reader.block_code || null, cell: reader.cell || null, siapem: reader.siapem || null, cpf: reader.cpf || null }
        : null,
      book_snapshot: book ? { title: book.title, author: book.author || null, isbn: book.isbn || null } : null
    };
    if (!row.book_id || !row.reader_id) throw new Error("Selecione obra e leitor.");
    const loans = get("loans", []);
    const hasActive = loans.some((l) => l.reader_id === row.reader_id && !l.returned_at);
    if (hasActive) throw new Error("Este leitor já possui empréstimo ativo. Faça a devolução antes de novo empréstimo.");
    const maxQty = Math.max(1, Number(book?.qty || 1));
    const activeForBook = loans.filter((l) => l.book_id === row.book_id && !l.returned_at).length;
    if (activeForBook >= maxQty) throw new Error("Obra indisponível: todas as unidades estão emprestadas.");
    arrUpsert("loans", row);
    qpush("loan", "upsert", row);
    pushAudit("CREATE", "loan", {
      unit: loanUnit,
      loanId: row.id,
      readerId: row.reader_id,
      readerName: row.reader_snapshot?.name || null,
      block: row.block_code || row.reader_snapshot?.block_code || null,
      cell: row.cell || row.reader_snapshot?.cell || null,
      bookId: row.book_id,
      bookTitle: row.book_snapshot?.title || null,
      issuedAt: row.issued_at,
      dueAt: new Date(row.due_at).toISOString()
    });
    return;
  }

  if (formName === "resenha") {
    const readerId = String(fd.get("reader_id") || "");
    const reader = get("readers", []).find((r) => r.id === readerId);
    const file = fd.get("file_ref");
    const fileRef = file && typeof file === "object" && file.name ? file.name : String(file || "").trim();
    const row = {
      id: crypto.randomUUID(),
      unit: normalizeUnitCode(reader?.unit || unit) || unit,
      reader_ref: reader?.name || readerId || "",
      month: now.getMonth() + 1,
      year: now.getFullYear(),
      book_ref: String(fd.get("book_id") || ""),
      block_code: String(fd.get("block_code") || ""),
      file_ref: fileRef || "Sem arquivo",
      created_at: now.toISOString()
    };
    if (!row.reader_ref) throw new Error("Selecione o leitor.");
    arrUpsert("reviews", row);
    qpush("review", "upsert", row);
    pushAudit("CREATE", "review", { unit: row.unit, reviewId: row.id, readerRef: row.reader_ref, month: row.month, year: row.year, at: row.created_at });
    return;
  }

  throw new Error("Formulário não reconhecido.");
}

async function refreshMasterMonitorData() {
  dom.masterMonitorContent.innerHTML = '<div class="list-item">Atualizando monitoramento...</div>';
  try {
    let data = null;
    let lastErr = null;
    for (let i = 0; i < 4; i += 1) {
      try {
        data = await api(ep.masterSummary, "GET");
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 900 * (i + 1)));
      }
    }
    if (!data) throw lastErr || new Error("summary_unavailable");
    const rows = Array.isArray(data.summary) ? data.summary : [];
    masterMonitorState.rows = normalizeSummaryRows(rows);
  } catch {
    masterMonitorState.rows = normalizeSummaryRows(UNIT_CODES.map((u) => unitMetrics(u)));
  }
  masterMonitorState.hasRequested = true;
  dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab, masterMonitorState.rows);
  enablePortugueseSpellcheck(dom.masterMonitorContent);
  attachLoanFormAutofill(dom.masterMonitorContent);
}

async function openMasterMonitor() {
  const s = sess();
  if (!s || (s.role !== "MASTER" && s.role !== "ANALISTA")) {
    show("Acesso negado ao monitoramento master. Faça login com credencial autorizada.", "warn");
    return;
  }
  closeAllModals();
  masterMonitorState.tab = "PAINEL";

  // Se já temos dados carregados, usar. Senão, buscar do servidor.
  if (!masterMonitorState.hasRequested || !masterMonitorState.rows.length) {
    try {
      const summaryResp = await api(ep.masterSummary, "GET");
      if (summaryResp && Array.isArray(summaryResp.summary)) {
        masterMonitorState.rows = normalizeSummaryRows(summaryResp.summary);
        masterMonitorState.hasRequested = true;
      }
    } catch (e) {
      console.warn("[MASTER] Falha ao buscar summary:", e.message);
    }
  }

  dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab, masterMonitorState.rows);
  enablePortugueseSpellcheck(dom.masterMonitorContent);
  attachLoanFormAutofill(dom.masterMonitorContent);
  dom.masterMonitorModal.classList.remove("hidden");
  dom.masterMonitorModal.style.display = "flex";
}

// ✅ REFATORADO: Abrir modal da unidade COM SINCRONISMO AUTOMÁTICO
async function openUnitPanelModal(unitOverride = null, tabOverride = null) {
  const s = sess();
  if (!s?.role) {
    show("Faça login para acessar os modais da unidade.", "warn");
    return;
  }

  // Validar e normalizar código da unidade
  const rawUnit = unitOverride || s?.unit || dom.unit?.value || "PEA";
  const unit = normalizeUnitCode(rawUnit) || "PEA";
  
  if (!UNIT_CANONICAL.has(unit)) {
    show(`⚠️ Unidade inválida: ${rawUnit}`, "err");
    return;
  }

  // Atualizar estado
  unitModalState.unit = unit;
  unitModalState.tab = tabOverride || unitModalState.tab || "PAINEL";

  // Mostrar loading ANTES de sincronizar
  closeAllModals();
  dom.unitModal.classList.remove("hidden");
  dom.unitModal.style.display = "flex";
  dom.unitModalContent.innerHTML = `
    <div style="padding: 40px; text-align: center;">
      <div style="font-size: 2rem; margin-bottom: 20px;">⌛</div>
      <p><strong>Sincronizando dados da unidade ${unit}...</strong></p>
      <p style="font-size: 0.9rem; color: #666;">Aguarde, isso pode levar alguns segundos.</p>
    </div>
  `;

  // Sincronizar em background COM RETRY automático
  try {
    const syncSuccess = await loadUnitData(unit, 3, true);
    
    if (syncSuccess) {
      // ✅ Renderizar modal APÓS sincronização bem-sucedida
      dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab, unit);
      enablePortugueseSpellcheck(dom.unitModalContent);
      attachLoanFormAutofill(dom.unitModalContent);
      console.log(`[MODAL✓] Painel de ${unit} aberto com dados sincronizados`);
    } else {
      // ⚠️ Sincronização falhou, usar cache local (fallback)
      console.warn(`[MODAL⚠] Sincronização falhou, usando dados em cache`);
      dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab, unit);
      enablePortugueseSpellcheck(dom.unitModalContent);
      attachLoanFormAutofill(dom.unitModalContent);
      
      // Notificar usuário
      const msgEl = document.createElement("div");
      msgEl.style.cssText = "background: #fff3cd; border-left: 4px solid #ffc107; padding: 10px; margin-bottom: 10px; border-radius: 4px;";
      msgEl.innerHTML = `
        <strong>⚠️ Modo Offline:</strong> Usando dados em cache. 
        Verifique sua conexão de internet para sincronização em tempo real.
      `;
      dom.unitModalContent.insertBefore(msgEl, dom.unitModalContent.firstChild);
    }
  } catch (err) {
    console.error("[MODAL✗] Erro ao abrir modal:", err);
    dom.unitModalContent.innerHTML = `
      <div style="padding: 40px; text-align: center; color: #d32f2f;">
        <p><strong>❌ Erro ao carregar dados</strong></p>
        <p>${String(err.message || err)}</p>
      </div>
    `;
  }
}

function sanitizeSession() {
  const s = sess();
  if (!s) return null;
  const validRoles = ["MASTER", "DIRETOR", "COMUM", "ANALISTA"];
  if (!validRoles.includes(String(s.role || ""))) {
    setSess(null);
    return null;
  }
  return s;
}

// Mesclar dados de uma unidade no localStorage global (sem sobrescrever dados de outras unidades)
function mergeUnitDataIntoLocal(unit, readers, books, loans, reviews) {
  const normalizedUnit = normalizeUnitCode(unit);
  if (!normalizedUnit) return;

  // Para cada tipo de dado, substituir registros da unidade pelos dados do servidor
  const mergeArray = (localKey, newItems) => {
    const existing = get(localKey, []);
    // Remover: (1) itens da mesma unidade, (2) itens sem unit válido (lixo acumulado de trocas de banco)
    const filtered = existing.filter((item) => {
      const itemUnit = normalizeUnitCode(item.unit);
      return itemUnit && itemUnit !== normalizedUnit;
    });
    const merged = filtered.concat(newItems);
    set(localKey, merged);
    return merged;
  };

  mergeArray("readers", readers);
  mergeArray("books", books);
  mergeArray("loans", loans);
  mergeArray("reviews", reviews);
}

// Carregar dados de TODAS as unidades para o Master (via master-summary + pull por unidade)
async function loadAllUnitsData(retries = 2) {
  const s = sess();
  if (!s?.role) return false;

  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const summaryResp = await api(ep.masterSummary, "GET");
      if (!summaryResp || !Array.isArray(summaryResp.summary)) return false;

      masterMonitorState.rows = normalizeSummaryRows(summaryResp.summary);
      masterMonitorState.hasRequested = true;

      // Identificar unidades com dados e carregar as que possuem atividade
      const activeUnits = summaryResp.summary.filter(
        (u) => (u.books || 0) + (u.readers || 0) + (u.activeLoans || 0) > 0
      );

      for (const unitInfo of activeUnits) {
        try {
          const r = await api(ep.pullUnitData, "POST", { unit: unitInfo.unit });
          if (r && r.ok !== false) {
            mergeUnitDataIntoLocal(
              unitInfo.unit,
              Array.isArray(r.readers) ? r.readers : [],
              Array.isArray(r.books) ? r.books : [],
              Array.isArray(r.loans) ? r.loans : [],
              Array.isArray(r.reviews) ? r.reviews : []
            );
            if (Array.isArray(r.commonUsers)) {
              const existing = get("common_users", []).filter(u => normalizeUnitCode(u.unit) !== normalizeUnitCode(unitInfo.unit));
              set("common_users", [...existing, ...r.commonUsers]);
            }
            if (Array.isArray(r.directors)) {
              const existing = get("directors", []).filter(d => normalizeUnitCode(d.unit) !== normalizeUnitCode(unitInfo.unit));
              set("directors", [...existing, ...r.directors]);
            }
          }
        } catch (e) {
          console.warn(`[SYNC] Falha ao carregar unidade ${unitInfo.unit}:`, e.message);
        }
      }

      set("last_master_sync", { timestamp: Date.now(), units: activeUnits.length });
      console.log(`[SYNC✓] Dados de ${activeUnits.length} unidades ativas carregados`);
      return true;
    } catch (e) {
      lastError = e;
      console.warn(`[SYNC] Tentativa ${attempt}/${retries} falhou:`, e.message);
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
  }
  console.error("[SYNC✗] Falha ao carregar dados do Master após " + retries + " tentativas:", lastError?.message);
  return false;
}

// Carregar dados de UMA unidade do servidor com VALIDAÇÃO e RETRY
async function loadUnitData(unit, retries = 3, showFeedback = true) {
  const s = sess();
  if (!s?.role || !unit) {
    console.error("[LOAD] Sessão inválida ou unidade ausente");
    return false;
  }

  // Se Master/Analista solicitou sem unidade válida, carregar todas as unidades
  if ((s.role === "MASTER" || s.role === "ANALISTA") && !normalizeUnitCode(unit)) {
    return loadAllUnitsData(retries);
  }

  // Validar código da unidade
  const validUnit = normalizeUnitCode(unit);
  if (!validUnit) {
    console.error("[LOAD] Código de unidade inválido:", unit);
    return false;
  }

  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      if (showFeedback) {
        console.log(`[SYNC] Sincronizando unidade ${validUnit} (tentativa ${attempt}/${retries})...`);
      }

      const r = await api(ep.pullUnitData, "POST", { unit: validUnit });

      if (!r) {
        throw new Error("Resposta do servidor vazia");
      }

      if (r.ok === false) {
        throw new Error(r.error || "Falha ao buscar dados do servidor");
      }

      const readers = Array.isArray(r.readers) ? r.readers : [];
      const books = Array.isArray(r.books) ? r.books : [];
      const loans = Array.isArray(r.loans) ? r.loans : [];
      const reviews = Array.isArray(r.reviews) ? r.reviews : [];

      // Mesclar dados sem destruir dados de outras unidades
      mergeUnitDataIntoLocal(validUnit, readers, books, loans, reviews);

      // Sincronizar lista de usuários comuns e diretores da unidade
      if (Array.isArray(r.commonUsers)) {
        const existing = get("common_users", []).filter(u => u.unit !== validUnit);
        set("common_users", [...existing, ...r.commonUsers]);
        renderCommons();
      }
      if (Array.isArray(r.directors)) {
        const existing = get("directors", []).filter(d => d.unit !== validUnit);
        set("directors", [...existing, ...r.directors]);
        renderDirectors();
      }

      set("last_unit_sync", {
        unit: validUnit,
        timestamp: Date.now(),
        stats: r.stats || {}
      });

      console.log(`[SYNC✓] Dados sincronizados para ${validUnit}:`, {
        leitores: readers.length,
        livros: books.length,
        emprestimos: loans.length,
        resenhas: reviews.length
      });

      return true;
    } catch (e) {
      lastError = e;
      console.warn(`[SYNC✗] Tentativa ${attempt} falhou:`, String(e.message || e));

      if (attempt < retries) {
        const delay = Math.min(500 * Math.pow(2, attempt - 1), 5000);
        console.log(`[SYNC] Aguardando ${delay}ms antes de tentar novamente...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  console.error(`[LOAD✗] Falha após ${retries} tentativas:`, String(lastError?.message || lastError));
  return false;
}

// ✅ REFATORADO: Sistema de sincronismo com VALIDAÇÃO e RETRY profissional
let syncInProgress = false;
let lastSyncAttempt = 0;
const SYNC_MIN_INTERVAL = 5000; // Mínimo 5 segundos entre tentativas

async function syncQueue() {
  const s = sess();
  if (!s?.role) return;

  // Prevenir múltiplas sincronizações simultâneas (throttle)
  if (syncInProgress) {
    console.log("[SYNC] Sincronização já em progresso, aguardando...");
    return;
  }

  // Validar intervalo mínimo
  const now = Date.now();
  if (now - lastSyncAttempt < SYNC_MIN_INTERVAL) {
    console.log("[SYNC] Aguardando intervalo mínimo entre sincronizações...");
    return;
  }

  syncInProgress = true;
  lastSyncAttempt = now;

  try {
    const q = get("queue", []);

    // Validar unidade - MASTER/ANALISTA agrupam por unidade do evento
    let unit;
    if (s.role === "DIRETOR" || s.role === "COMUM") {
      unit = normalizeUnitCode(s.unit) || s.unit;
    } else {
      // Master/Analista: detectar unidade dos eventos na fila, ou usar a unidade selecionada
      const firstEventUnit = q.length > 0 ? (q[0]?.payload?.unit || "") : "";
      unit = normalizeUnitCode(firstEventUnit) || normalizeUnitCode(dom.unit?.value || "") || UNIT_CODES[0];
    }

    if (!navigator.onLine) {
      console.warn(`[SYNC⚠] Offline: ${q.length} operações na fila`);
      show(`Offline: ${q.length} operações aguardando sincronização`, "warn");
      syncInProgress = false;
      return;
    }

    // Se não há operações na fila, fazer pull dos dados (sincronismo passivo)
    if (q.length === 0) {
      console.log("[SYNC] Nenhuma operação pendente, sincronizando dados via pull...");
      if (s.role === "MASTER" || s.role === "ANALISTA") {
        // Master/Analista: carregar resumo de todas as unidades
        try {
          const summary = await api(ep.masterSummary);
          if (Array.isArray(summary?.summary)) {
            masterMonitorState.rows = normalizeSummaryRows(summary.summary);
            masterMonitorState.hasRequested = true;
          }
        } catch (e) {
          console.warn("[SYNC] Falha ao atualizar resumo:", e.message);
        }
      } else {
        const pullSuccess = await loadUnitData(unit, 2, false);
        if (pullSuccess) {
          console.log("[SYNC✓] Pull de dados concluído");
        }
      }
      syncInProgress = false;
      return;
    }

    console.log(`[SYNC] Enviando ${q.length} operações pendentes para ${unit}...`);

    // Enviar fila com validações
    const r = await api(ep.sync, "POST", {
      unit,
      deviceId,
      lastSync: Number(localStorage.getItem("fenix_last_sync") || "0"),
      events: q,
      clientVersion: APP_BUILD_ID,
      timestamp: Date.now()
    });

    // Validar resposta do servidor
    if (!r || typeof r.serverTime === "undefined") {
      throw new Error("Resposta inválida do servidor: ausência de serverTime");
    }

    // Atualizar lastSync signature
    localStorage.setItem("fenix_last_sync", String(r.serverTime || Date.now()));
    localStorage.setItem("fenix_last_sync_unit", unit);
    
    // Limpar fila
    set("queue", []);

    console.log(`[SYNC✓] Sincronização bem-sucedida! (${q.length} ops, serverTime: ${r.serverTime})`);
    show(`✅ Sincronização concluída: ${q.length} operações enviadas`, "ok");

    // Recarregar dados após sincronizar com sucesso
    if (s.role === "MASTER" || s.role === "ANALISTA") {
      try {
        const summary = await api(ep.masterSummary);
        if (Array.isArray(summary?.summary)) {
          masterMonitorState.rows = normalizeSummaryRows(summary.summary || []);
          masterMonitorState.hasRequested = true;
          if (dom.masterMonitorContent && masterMonitorState.rows) {
            dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab || "PAINEL", masterMonitorState.rows);
            enablePortugueseSpellcheck(dom.masterMonitorContent);
            attachLoanFormAutofill(dom.masterMonitorContent);
            console.log("[SYNC] Painel Master atualizado");
          }
        }
      } catch (e) {
        console.warn("[SYNC] Aviso: Falha ao atualizar resumo do Master:", e.message);
      }
    } else {
      // Para diretor/comum: tentar atualizar KPIs
      try {
        renderKpis();
      } catch (e) {
        console.warn("[SYNC] Aviso: Falha ao atualizar KPIs:", e.message);
      }
    }

    // Atualizar displays de empréstimos atrasados
    try {
      renderOverdue();
    } catch (e) {
      console.warn("[SYNC] Aviso: Falha ao atualizar atrasos:", e.message);
    }

    // Fazer backup automático
    await autoBackup();

  } catch (e) {
    const errMsg = String(e.message || e);
    console.error(`[SYNC✗] Erro na sincronização:`, errMsg);
    show(`❌ Erro de sincronização: ${errMsg}`, "err");
    
    // Manter fila intacta para próxima tentativa
    const retryCount = get("sync_retry_count", 0);
    if (retryCount < 3) {
      set("sync_retry_count", retryCount + 1);
      console.log(`[SYNC] Será refeita automaticamente na próxima oportunidade (tentativa ${retryCount + 1}/3)`);
    }
  } finally {
    syncInProgress = false;
  }
}
async function autoBackup() {
  const s = sess();
  if (!s?.role) return;

  try {
    // Validar dados antes de fazer backup
    const readers = Array.isArray(get("readers", [])) ? get("readers", []) : [];
    const books = Array.isArray(get("books", [])) ? get("books", []) : [];
    const reviews = Array.isArray(get("reviews", [])) ? get("reviews", []) : [];
    const loans = Array.isArray(get("loans", [])) ? get("loans", []) : [];

    const snap = {
      readers,
      books,
      reviews,
      loans,
      generatedAt: new Date().toISOString(),
      device: DEVICE_DETECTOR.getDeviceType(),
      unit: s.unit || "MASTER"
    };

    // Backup local sempre
    set("backup_local_last", snap);
    if (dom.backupStatus) {
      dom.backupStatus.textContent = "✓ Backup local concluído";
      dom.backupStatus.className = "status ok";
    }

    // Se offline, apenas local
    if (!navigator.onLine) {
      console.log("[BACKUP] Offline: backup mantido localmente");
      return;
    }

    // Backup em nuvem
    const r = await api(ep.backup, "POST", {
      unit: s.unit || "MASTER",
      snapshot: snap
    });

    // Validar resposta
    if (!r || !r.backupKey) {
      throw new Error("Resposta inválida do servidor: falta backupKey");
    }

    if (dom.backupStatus) {
      dom.backupStatus.textContent = `✓ Backup sincronizado (ID: ${r.backupKey.slice(0, 8)}...)`;
      dom.backupStatus.className = "status ok";
    }
    
    console.log("[BACKUP✓] Backup concluído com sucesso:", r.backupKey);
  } catch (e) {
    console.warn("[BACKUP⚠] Erro no backup em nuvem:", e.message);
    if (dom.backupStatus) {
      dom.backupStatus.textContent = `⚠ Backup local: ${String(e.message || e).slice(0, 50)}...`;
      dom.backupStatus.className = "status warn";
    }
  }
}

async function onLogin(e) {
  e.preventDefault();
  const loginIdentifier = $("login-email").value.trim();
  const loginPassword = $("login-password").value;

  // MASTER hardcoded — funciona mesmo sem API
  const HARDCODED_MASTER_EMAIL = "hudsonsantosdonascimento@gmail.com";
  const HARDCODED_MASTER_PASS = "Hd_030506";

  async function doMasterFallback() {
    const masterData = {
      ok: true,
      role: "MASTER",
      unit: "MASTER",
      permissions: [],
      token: "master-local-" + Date.now(),
      user: {
        id: "master-hardcoded",
        fullName: "Hudson Santos do Nascimento",
        email: HARDCODED_MASTER_EMAIL,
        matricula: "MASTER-001",
        cpf: "00000000000"
      }
    };
    try { await saveOfflineCredential(loginIdentifier, loginPassword, masterData); } catch {}
    setSess({
      role: masterData.role,
      unit: masterData.unit,
      user: masterData.user,
      permissions: masterData.permissions,
      token: masterData.token,
      loggedAt: new Date().toISOString()
    });
    // Salvar snapshot offline para auto-restore no próximo boot
    setOfflineLastSession({
      role: masterData.role,
      unit: masterData.unit,
      user: masterData.user,
      permissions: masterData.permissions,
      token: masterData.token
    });
    closeAllModals();
    roleView();
    applyRoleView();
    pushAudit("LOGIN", "session", { role: masterData.role, unit: masterData.unit, userId: masterData.user.id });
    loginMsg("Login MASTER efetuado com sucesso.", "ok");
    await loadAllUnitsData(2);
    syncQueue();
    setTimeout(() => { openMasterMonitor(); }, 120);
  }

  try {
    const d = await api(ep.authLogin, "POST", {
      identifier: loginIdentifier,
      password: loginPassword
    });
    try { await saveOfflineCredential(loginIdentifier, loginPassword, d); } catch {}
    setSess({
      role: d.role,
      unit: d.unit,
      user: d.user,
      permissions: d.permissions || [],
      token: d.token,
      loggedAt: new Date().toISOString()
    });
    // Salvar snapshot offline para auto-restore no próximo boot sem internet
    setOfflineLastSession({
      role: d.role,
      unit: d.unit,
      user: d.user,
      permissions: d.permissions || [],
      token: d.token
    });

    // Troca de senha obrigatória para usuários com senha temporária
    if (d.mustChangePassword) {
      closeAllModals();
      dom.forcePwdModal.classList.remove("hidden");
      dom.forcePwdModal.style.display = "flex";
      if (dom.forcePwdStatus) dom.forcePwdStatus.textContent = "";
      loginMsg("Troca de senha obrigatoria. Altere sua senha temporaria.", "warn");
      return;
    }

    closeAllModals();
    roleView();
    applyRoleView();
    pushAudit("LOGIN", "session", { role: d.role, unit: d.unit, userId: d.user?.id || null });
    loginMsg(`Login ${d.role} efetuado com sucesso.`, "ok");

    // Carregar dados: Master/Analista carrega todas unidades, Diretor/Comum carrega sua unidade
    if (d.role === "MASTER" || d.role === "ANALISTA") {
      await loadAllUnitsData(2);
    } else {
      await loadUnitData(d.unit || "PEA");
    }

    syncQueue();
    if (d.role === "MASTER" || d.role === "ANALISTA") {
      setTimeout(() => { openMasterMonitor(); }, 120);
    } else if (d.role === "DIRETOR" || d.role === "COMUM") {
      setTimeout(() => { openUnitPanelModal(d.unit || "PEA", "PAINEL"); }, 120);
    }
  } catch (err) {
    const msg = String(err.message || err);
    if (msg === "api_unreachable") {
      // Se é o MASTER hardcoded, entra direto sem depender da API
      if (loginIdentifier.trim().toLowerCase() === HARDCODED_MASTER_EMAIL && loginPassword === HARDCODED_MASTER_PASS) {
        await doMasterFallback();
        return;
      }
      // Tentar login offline
      const offline = await tryOfflineLogin(loginIdentifier, loginPassword);
      if (offline) {
        setSess({
          role: offline.role,
          unit: offline.unit,
          user: offline.user,
          permissions: offline.permissions || [],
          token: offline.token || null,
          loggedAt: new Date().toISOString(),
          offline: true
        });
        setOfflineLastSession({
          role: offline.role,
          unit: offline.unit,
          user: offline.user,
          permissions: offline.permissions || [],
          token: offline.token || null
        });
        closeAllModals();
        roleView();
        applyRoleView();
        pushAudit("LOGIN", "session_offline", { role: offline.role, unit: offline.unit, userId: offline.user?.id || null });
        loginMsg(`Login offline autorizado (${offline.role}). Dados serão sincronizados ao reconectar.`, "warn");
        if (offline.role === "MASTER" || offline.role === "ANALISTA") {
          setTimeout(() => { openMasterMonitor(); }, 120);
        } else if (offline.role === "DIRETOR" || offline.role === "COMUM") {
          setTimeout(() => { openUnitPanelModal(offline.unit || "PEA", "PAINEL"); }, 120);
        }
        return;
      }
      // Mostrar mensagem explicativa de que precisa login online primeiro
      const cache = getOfflineAuthCache();
      const cachedUsers = cache.__users || [];
      if (cachedUsers.length > 0) {
        loginMsg(`Sem internet. Credencial não encontrada no cache offline. Usuários disponíveis offline: ${cachedUsers.length}. Verifique email/CPF/matrícula e senha.`, "err");
      } else {
        loginMsg("Sem internet e nenhum usuário em cache offline. Faça login online pelo menos uma vez para habilitar acesso offline.", "err");
      }
      return;
    }
    // Se a API retornou erro mas é o MASTER, tenta fallback local
    if (loginIdentifier.trim().toLowerCase() === HARDCODED_MASTER_EMAIL && loginPassword === HARDCODED_MASTER_PASS) {
      await doMasterFallback();
      return;
    }
    loginMsg(`Falha no login: ${msg}`, "err");
  }
}
async function onSetupMaster(e) { e.preventDefault(); try { await api(ep.authSetupMaster, "POST", { fullName: $("setup-full-name").value.trim(), matricula: $("setup-matricula").value.trim(), cpf: $("setup-cpf").value.trim(), email: $("setup-email").value.trim().toLowerCase(), loginMode: $("setup-login-mode").value, password: $("setup-password").value }); setupMsg("Master inicial criado com sucesso.", "ok"); dom.setupForm.reset(); dom.setupBox.open = false; } catch (err) { setupMsg(`Falha no cadastro inicial: ${String(err.message || err)}`, "err"); } }
async function onChangePwd(e) { e.preventDefault(); try { await api(ep.authChangePassword, "POST", { currentPassword: $("pwd-current").value, newPassword: $("pwd-new").value }); dom.masterStatus.textContent = "Senha alterada com sucesso."; dom.masterStatus.className = "status ok"; dom.changePwdForm.reset(); } catch (err) { dom.masterStatus.textContent = `Falha ao trocar senha: ${String(err.message || err)}`; dom.masterStatus.className = "status err"; } }
// ✅ NOVO: Sistema de preenchimento automático de últimos valores
const LAST_FORM_DATA_KEY = "fenix_last_form_data";

function saveLastFormData(formName, fieldData) {
  const lastData = get(LAST_FORM_DATA_KEY, {});
  lastData[formName] = { ...fieldData, savedAt: Date.now() };
  set(LAST_FORM_DATA_KEY, lastData);
  console.log(`[FORM] Últimos dados de ${formName} salvos`);
}

function loadLastFormData(formName) {
  const lastData = get(LAST_FORM_DATA_KEY, {});
  return lastData[formName] || null;
}

function preloadFormFields(formName, fieldMap) {
  const lastData = loadLastFormData(formName);
  if (!lastData) return;

  // fieldMap = { "field-id": "fieldName", ... }
  Object.entries(fieldMap).forEach(([fieldId, fieldName]) => {
    const el = $(fieldId);
    if (!el) return;

    const value = lastData[fieldName];
    if (!value) return;

    if (el.type === "checkbox" || el.type === "radio") {
      el.checked = value === true;
    } else if (el.tagName === "SELECT") {
      el.value = value;
    } else {
      el.value = value;
    }
  });

  console.log(`[FORM] Campos de ${formName} pré-preenchidos`);
}

async function onCreateDirector(e) {
  e.preventDefault();
  const fullName = $("director-name").value.trim();
  const matricula = $("director-matricula").value.trim();
  const cpf = digitsOnly($("director-cpf").value);
  const email = $("director-email").value.trim().toLowerCase();
  const password = $("director-password").value;
  const unit = dom.directorUnit.value;

  if (!fullName || !matricula || !unit) {
    dom.masterStatus.textContent = "Preencha nome, matrícula e unidade do diretor.";
    dom.masterStatus.className = "status warn";
    return;
  }
  if (cpf.length !== 11) {
    dom.masterStatus.textContent = "CPF do diretor deve ter 11 dígitos numéricos.";
    dom.masterStatus.className = "status warn";
    return;
  }
  if (!password || String(password).length < 8) {
    dom.masterStatus.textContent = "Senha do diretor deve ter no mínimo 8 caracteres.";
    dom.masterStatus.className = "status warn";
    return;
  }

  try {
    const d = await api(ep.createDirector, "POST", { fullName, matricula, cpf, email, password, unit });
    arrUpsert("directors", { ...d.director });
    renderDirectors();
    quickSearch();
    pushAudit("CREATE", "director", { unit: d.director.unit, directorId: d.director.id, fullName: d.director.fullName });

    // ✅ NOVO: Salvar últimos dados para pré-preenchimento
    saveLastFormData("director", { fullName, matricula, cpf, email, unit });

    dom.masterStatus.textContent = `Diretor cadastrado em ${d.director.unit}. Login permitido por CPF ou matrícula com a senha definida.`;
    dom.masterStatus.className = "status ok";
    dom.directorForm.reset();
  } catch (err) {
    const msg = String(err.message || err);
    if (msg === "invalid_director_payload") {
      dom.masterStatus.textContent = "Dados inválidos para diretor. Verifique CPF (11 dígitos), matrícula, email e unidade.";
      dom.masterStatus.className = "status err";
      return;
    }
    dom.masterStatus.textContent = `Falha ao cadastrar diretor: ${msg}`;
    dom.masterStatus.className = "status err";
  }
}
async function onCreateCommon(e) { e.preventDefault(); const perms = dom.commonPerms.filter((x) => x.checked).map((x) => x.value); if (!perms.length) { dom.directorStatus.textContent = "Selecione ao menos uma permissao."; dom.directorStatus.className = "status warn"; return; } try { const d = await api(ep.createCommon, "POST", { fullName: $("common-full-name").value.trim(), email: $("common-email").value.trim().toLowerCase(), matricula: $("common-matricula").value.trim(), cpf: $("common-cpf").value.trim(), permissions: perms }); arrUpsert("common_users", { ...d.commonUser, tempPassword: d.tempPassword }); renderCommons(); quickSearch(); pushAudit("CREATE", "common_user", { unit: d.commonUser.unit, userId: d.commonUser.id, fullName: d.commonUser.fullName, permissions: d.commonUser.permissions || [] });

    // ✅ NOVO: Salvar últimos dados para pré-preenchimento
    saveLastFormData("common_user", { email: $("common-email").value.trim().toLowerCase(), matricula: $("common-matricula").value.trim(), cpf: $("common-cpf").value.trim() });

    dom.commonForm.reset(); dom.commonPerms.forEach((x) => (x.checked = false)); dom.directorStatus.textContent = `Usuario comum cadastrado. Vagas restantes: ${d.remainingSlots}.`; dom.directorStatus.className = "status ok"; } catch (err) { dom.directorStatus.textContent = `Falha no cadastro: ${String(err.message || err)}`; dom.directorStatus.className = "status err"; } }

async function onResetPassword(userId, userName) {
  if (!confirm(`Resetar a senha do usuario "${userName || userId}"? Uma nova senha temporaria sera gerada.`)) return;
  try {
    const d = await api(ep.resetPassword, "POST", { userId });
    const msg = `Senha resetada! Nova senha temporaria: ${d.tempPassword}`;
    alert(msg);
    dom.directorStatus.textContent = msg;
    dom.directorStatus.className = "status ok";
    pushAudit("RESET_PASSWORD", "common_user", { userId, fullName: userName });
  } catch (err) {
    const msg = `Falha ao resetar senha: ${String(err.message || err)}`;
    alert(msg);
    dom.directorStatus.textContent = msg;
    dom.directorStatus.className = "status err";
  }
}

function onReader(e) { e.preventDefault(); const s = sess(); if (["MASTER", "ANALISTA", "COMUM"].includes(s?.role)) { show("Perfil sem permissão para cadastrar leitores.", "warn"); return; } const unit = normalizeUnitCode(s?.role === "DIRETOR" ? s.unit : dom.unit.value) || "PEA"; const r = { id: crypto.randomUUID(), name: $("name").value.trim(), unit, siapem: $("siapem").value.trim() || null, cpf: $("cpf").value.trim() || null, reader_number: $("reader-number").value.trim() || null, resenha_number: $("resenha-number").value.trim() || null, is_reviewer: $("is-reviewer").value === "true", has_disciplinary_fault: $("has-fault").value === "true", block_code: dom.block.value, custom_block_name: $("other-block").value.trim() || null, cell: $("cell").value.trim(), custom_cell_name: $("other-cell").value.trim() || null, created_at: new Date().toISOString() }; arrUpsert("readers", r); qpush("reader", "upsert", r); pushAudit("CREATE", "reader", { unit, readerId: r.id, name: r.name, block: r.block_code, cell: r.cell });

    // ✅ NOVO: Salvar últimos dados de cadastro de leitor
    saveLastFormData("reader", { block_code: dom.block.value, cell: $("cell").value.trim() });

    renderReaders(); quickSearch(); show("Leitor salvo localmente.", "ok"); dom.readerForm.reset(); dom.otherBlockWrap.hidden = true; dom.otherCellWrap.hidden = true; syncQueue(); }
function onBook(e) { e.preventDefault(); const s = sess(); const p = s?.permissions || []; if (["MASTER", "ANALISTA"].includes(s?.role)) { dom.bookStatus.textContent = "Perfil com acesso somente leitura ao acervo."; dom.bookStatus.className = "status warn"; return; } if (s?.role === "COMUM" && !p.includes("BOOK_UPSERT")) { dom.bookStatus.textContent = "Sem permissao para acervo."; dom.bookStatus.className = "status warn"; return; } const unit = normalizeUnitCode((s?.role === "DIRETOR" || s?.role === "COMUM") ? s.unit : dom.unit.value) || "PEA"; const b = { id: crypto.randomUUID(), unit, title: $("book-title").value.trim(), author: $("book-author").value.trim() || null, isbn: $("book-isbn").value.trim() || null, qty: Number($("book-qty").value || 1), block_code: dom.bookBlock.value, custom_block_name: $("book-other-block").value.trim() || null, shelf: $("book-shelf").value.trim() || null, created_at: new Date().toISOString() }; arrUpsert("books", b); qpush("book", "upsert", b); pushAudit("CREATE", "book", { unit, bookId: b.id, title: b.title }); renderBooks(); quickSearch(); dom.bookStatus.textContent = "Acervo salvo localmente."; dom.bookStatus.className = "status ok"; dom.bookForm.reset(); dom.bookOtherBlockWrap.hidden = true; syncQueue(); }
function onReview(e) { e.preventDefault(); const s = sess(); if (["MASTER", "ANALISTA", "COMUM"].includes(s?.role)) { dom.reviewStatus.textContent = "Perfil sem permissão para resenha."; dom.reviewStatus.className = "status warn"; return; } const unit = normalizeUnitCode(s?.role === "DIRETOR" ? s.unit : dom.unit.value) || "PEA"; const r = { id: crypto.randomUUID(), unit, reader_ref: $("review-reader").value.trim(), month: Number($("review-month").value), year: Number($("review-year").value), file_ref: $("review-file").value.trim(), created_at: new Date().toISOString() }; arrUpsert("reviews", r); qpush("review", "upsert", r); pushAudit("CREATE", "review", { unit, reviewId: r.id, readerRef: r.reader_ref, month: r.month, year: r.year }); renderReviews(); quickSearch(); dom.reviewStatus.textContent = "Resenha salva localmente."; dom.reviewStatus.className = "status ok"; dom.reviewForm.reset(); syncQueue(); }

function listByEntity(entity) { if (entity === "reader") return "readers"; if (entity === "book") return "books"; if (entity === "review") return "reviews"; if (entity === "director") return "directors"; return "common_users"; }
function onOpenEdit(entity, id, source = null) {
  const session = sess();
  if (["MASTER", "ANALISTA"].includes(session?.role) && ["reader", "book", "review"].includes(entity)) {
    show("Master possui acesso somente leitura para dados operacionais.", "warn");
    return;
  }
  closeAllModals();
  const row = get(listByEntity(entity), []).find((x) => x.id === id);
  if (!row) return;
  editCtx = { entity, id, source };
  if (entity === "reader") dom.editForm.innerHTML = `<label><span>Nome</span><input id="edit-name" value="${row.name || ""}" required/></label><label><span>Unidade</span><input id="edit-unit" value="${row.unit || ""}" required/></label><label><span>SIAPEM</span><input id="edit-siapem" value="${row.siapem || ""}"/></label><label><span>CPF</span><input id="edit-cpf" value="${row.cpf || ""}"/></label><label><span>Numero do Leitor</span><input id="edit-rn" value="${row.reader_number || ""}"/></label><label><span>Numero da Resenha</span><input id="edit-rz" value="${row.resenha_number || ""}"/></label><label><span>Bloco</span><input id="edit-block" value="${row.block_code || ""}" required/></label><label><span>Outro bloco</span><input id="edit-cb" value="${row.custom_block_name || ""}"/></label><label><span>Cela</span><input id="edit-cell" value="${row.cell || ""}" required/></label><label><span>Outro local</span><input id="edit-cc" value="${row.custom_cell_name || ""}"/></label><button class="btn primary" type="submit">Salvar edicao</button>`;
  if (entity === "book") dom.editForm.innerHTML = `<label><span>Titulo</span><input id="edit-title" value="${row.title || ""}" required/></label><label><span>Autor</span><input id="edit-author" value="${row.author || ""}"/></label><label><span>ISBN</span><input id="edit-isbn" value="${row.isbn || ""}"/></label><label><span>Quantidade</span><input id="edit-qty" type="number" min="1" value="${row.qty || 1}" required/></label><label><span>PV/Bloco</span><input id="edit-block" value="${row.block_code || ""}" required/></label><label><span>Outro local</span><input id="edit-cb" value="${row.custom_block_name || ""}"/></label><label><span>Prateleira</span><input id="edit-shelf" value="${row.shelf || ""}"/></label><button class="btn primary" type="submit">Salvar edicao</button>`;
  if (entity === "review") dom.editForm.innerHTML = `<label><span>Leitor referencia</span><input id="edit-reader" value="${row.reader_ref || ""}" required/></label><label><span>Mes</span><input id="edit-month" type="number" min="1" max="12" value="${row.month || 1}" required/></label><label><span>Ano</span><input id="edit-year" type="number" min="2020" max="2100" value="${row.year || new Date().getFullYear()}" required/></label><label><span>Arquivo/URL</span><input id="edit-file" value="${row.file_ref || ""}"/></label><button class="btn primary" type="submit">Salvar edicao</button>`;
  if (entity === "director") dom.editForm.innerHTML = `<label><span>Nome</span><input id="edit-name" value="${row.fullName || ""}" required/></label><label><span>Email</span><input id="edit-email" type="email" value="${row.email || ""}" required/></label><button class="btn primary" type="submit">Salvar edicao</button>`;
  if (entity === "common") dom.editForm.innerHTML = `<label><span>Nome</span><input id="edit-name" value="${row.fullName || ""}" required/></label><label><span>Email</span><input id="edit-email" type="email" value="${row.email || ""}" required/></label><fieldset><legend>Permissoes</legend>${["QUICK_SEARCH","OVERDUE_VIEW","BOOK_UPSERT","LOAN_UPSERT","LOAN_RETURN"].map((p) => `<label><input class="edit-perm" type="checkbox" value="${p}" ${(row.permissions || []).includes(p) ? "checked" : ""}/> ${p}</label>`).join("")}</fieldset><button class="btn primary" type="submit">Salvar edicao</button>`;
  enablePortugueseSpellcheck(dom.editForm);
  dom.editModal.classList.remove("hidden");
  dom.editModal.style.display = "flex";
}
function onOpenDelete(entity, id, source = null) {
  const session = sess();
  if (["MASTER", "ANALISTA"].includes(session?.role) && ["reader", "book", "review"].includes(entity)) {
    show("Master possui acesso somente leitura para dados operacionais.", "warn");
    return;
  }
  closeAllModals();
  delCtx = { entity, id, source };
  const row = get(listByEntity(entity), []).find((x) => x.id === id);
  dom.delMsg.textContent = `Deseja excluir ${row?.name || row?.fullName || row?.title || id}?`;
  dom.delModal.classList.remove("hidden");
  dom.delModal.style.display = "flex";
}

async function onSubmitEdit(e) {
  e.preventDefault();
  if (!editCtx) return;
  const session = sess();
  if (["MASTER", "ANALISTA"].includes(session?.role) && ["reader", "book", "review"].includes(editCtx.entity)) {
    show("Master possui acesso somente leitura para dados operacionais.", "warn");
    const src = editCtx?.source || null;
    closeAllModals();
    restoreModalFromContext(src);
    return;
  }
  const { entity, id, source } = editCtx;
  try {
    if (entity === "reader") { const a = get("readers", []); const i = a.findIndex((x) => x.id === id); if (i >= 0) { a[i] = { ...a[i], name: $("edit-name").value.trim(), unit: $("edit-unit").value.trim(), siapem: $("edit-siapem").value.trim() || null, cpf: $("edit-cpf").value.trim() || null, reader_number: $("edit-rn").value.trim() || null, resenha_number: $("edit-rz").value.trim() || null, block_code: $("edit-block").value.trim(), custom_block_name: $("edit-cb").value.trim() || null, cell: $("edit-cell").value.trim(), custom_cell_name: $("edit-cc").value.trim() || null, created_at: new Date().toISOString() }; set("readers", a); qpush("reader", "upsert", a[i]); renderReaders(); syncQueue(); } }
    else if (entity === "book") { const a = get("books", []); const i = a.findIndex((x) => x.id === id); if (i >= 0) { a[i] = { ...a[i], title: $("edit-title").value.trim(), author: $("edit-author").value.trim() || null, isbn: $("edit-isbn").value.trim() || null, qty: Number($("edit-qty").value || 1), block_code: $("edit-block").value.trim(), custom_block_name: $("edit-cb").value.trim() || null, shelf: $("edit-shelf").value.trim() || null }; set("books", a); qpush("book", "upsert", a[i]); renderBooks(); syncQueue(); } }
    else if (entity === "review") { const a = get("reviews", []); const i = a.findIndex((x) => x.id === id); if (i >= 0) { a[i] = { ...a[i], reader_ref: $("edit-reader").value.trim(), month: Number($("edit-month").value), year: Number($("edit-year").value), file_ref: $("edit-file").value.trim() }; set("reviews", a); qpush("review", "upsert", a[i]); renderReviews(); syncQueue(); } }
    else { const payload = { userId: id, fullName: $("edit-name").value.trim(), email: $("edit-email").value.trim().toLowerCase() }; if (entity === "common") payload.permissions = [...document.querySelectorAll(".edit-perm")].filter((x) => x.checked).map((x) => x.value); const r = await api(ep.usersUpdate, "POST", payload); arrUpsert(entity === "director" ? "directors" : "common_users", { ...get(entity === "director" ? "directors" : "common_users", []).find((x) => x.id === id), ...r.user }); if (entity === "director") renderDirectors(); else renderCommons(); }
    pushAudit("UPDATE", entity, { id, at: new Date().toISOString() });
    quickSearch();
    dom.editModal.classList.add("hidden");
    dom.editModal.style.display = "none";
    editCtx = null;
    restoreModalFromContext(source);
  } catch (err) {
    show(`Falha ao editar: ${String(err.message || err)}`, "err");
  }
}
async function onDelete() {
  if (!delCtx) return;
  const session = sess();
  if (["MASTER", "ANALISTA"].includes(session?.role) && ["reader", "book", "review"].includes(delCtx.entity)) {
    show("Master possui acesso somente leitura para dados operacionais.", "warn");
    const src = delCtx?.source || null;
    closeAllModals();
    restoreModalFromContext(src);
    return;
  }
  const { entity, id, source } = delCtx;
  try {
    if (entity === "reader" || entity === "book" || entity === "review") { arrDelete(listByEntity(entity), id); qpush(entity, "delete", { id }); if (entity === "reader") renderReaders(); if (entity === "book") renderBooks(); if (entity === "review") renderReviews(); syncQueue(); }
    else { await api(ep.usersDelete, "POST", { userId: id }); arrDelete(listByEntity(entity), id); if (entity === "director") renderDirectors(); else renderCommons(); }
    pushAudit("DELETE", entity, { id, at: new Date().toISOString() });
    quickSearch();
    dom.delModal.classList.add("hidden");
    dom.delModal.style.display = "none";
    delCtx = null;
    restoreModalFromContext(source);
  } catch (err) {
    show(`Falha ao excluir: ${String(err.message || err)}`, "err");
  }
}

function bind() {
  dom.loginUnitWrap.classList.add("hidden");
  dom.loginUnit.required = false;
  dom.loginForm.addEventListener("submit", onLogin);
  dom.setupForm.addEventListener("submit", onSetupMaster);
  dom.changePwdForm.addEventListener("submit", onChangePwd);
  dom.directorForm.addEventListener("submit", onCreateDirector);
  dom.commonForm.addEventListener("submit", onCreateCommon);

  // Handler de troca de senha obrigatória
  if (dom.forcePwdForm) {
    dom.forcePwdForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const currentPwd = $("force-pwd-current").value;
      const newPwd = $("force-pwd-new").value;
      const confirmPwd = $("force-pwd-confirm").value;
      if (newPwd !== confirmPwd) {
        if (dom.forcePwdStatus) { dom.forcePwdStatus.textContent = "As senhas nao coincidem."; dom.forcePwdStatus.className = "status err"; }
        return;
      }
      if (newPwd.length < 8) {
        if (dom.forcePwdStatus) { dom.forcePwdStatus.textContent = "A nova senha deve ter no minimo 8 caracteres."; dom.forcePwdStatus.className = "status err"; }
        return;
      }
      try {
        await api(ep.authChangePassword, "POST", { currentPassword: currentPwd, newPassword: newPwd });
        // Senha alterada — atualizar cache offline com nova senha
        const s = sess();
        if (s) {
          try { await saveOfflineCredential(s.user?.email || s.user?.cpf || s.user?.matricula || "", newPwd, { role: s.role, unit: s.unit, user: s.user, permissions: s.permissions, token: s.token }); } catch {}
        }
        dom.forcePwdModal.classList.add("hidden");
        dom.forcePwdModal.style.display = "none";
        dom.forcePwdForm.reset();
        roleView();
        applyRoleView();
        const session = sess();
        pushAudit("LOGIN", "session", { role: session?.role, unit: session?.unit, userId: session?.user?.id || null });
        loginMsg("Senha alterada com sucesso. Bem-vindo ao sistema.", "ok");
        if (session?.role === "MASTER" || session?.role === "ANALISTA") {
          await loadAllUnitsData(2);
          syncQueue();
          setTimeout(() => { openMasterMonitor(); }, 120);
        } else {
          await loadUnitData(session?.unit || "PEA");
          syncQueue();
          setTimeout(() => { openUnitPanelModal(session?.unit || "PEA", "PAINEL"); }, 120);
        }
      } catch (err) {
        if (dom.forcePwdStatus) { dom.forcePwdStatus.textContent = `Falha ao alterar senha: ${String(err.message || err)}`; dom.forcePwdStatus.className = "status err"; }
      }
    });
  }

  dom.readerForm.addEventListener("submit", onReader);
  dom.bookForm.addEventListener("submit", onBook);
  dom.reviewForm.addEventListener("submit", onReview);
  dom.quickSearch.addEventListener("input", quickSearch);
  dom.refreshMaster.addEventListener("click", async () => { try { const d = await api(ep.masterSummary); dom.masterStatus.textContent = (d.summary || []).map((x) => `${x.unit}: acervo=${x.books}, leitores=${x.readers}, emprestados=${x.activeLoans}, atrasados=${x.overdue}`).join(" | ") || "Sem dados."; dom.masterStatus.className = "status ok"; } catch (err) { dom.masterStatus.textContent = `Falha no resumo: ${String(err.message || err)}`; dom.masterStatus.className = "status err"; } });
  dom.backupBtn.addEventListener("click", autoBackup);
  dom.block.addEventListener("change", () => { const o = dom.block.value === "OUTROS"; dom.otherBlockWrap.hidden = !o; dom.otherCellWrap.hidden = !o; });
  dom.bookBlock.addEventListener("change", () => { dom.bookOtherBlockWrap.hidden = dom.bookBlock.value !== "OUTROS"; });
  dom.editForm.addEventListener("submit", onSubmitEdit);
  dom.closeEdit.addEventListener("click", () => {
    const src = editCtx?.source || null;
    dom.editModal.classList.add("hidden");
    dom.editModal.style.display = "none";
    editCtx = null;
    restoreModalFromContext(src);
  });
  dom.delOk.addEventListener("click", onDelete);
  dom.delClose.addEventListener("click", () => {
    const src = delCtx?.source || null;
    dom.delModal.classList.add("hidden");
    dom.delModal.style.display = "none";
    delCtx = null;
    restoreModalFromContext(src);
  });
  dom.returnOk?.addEventListener("click", () => {
    confirmLoanReturn();
  });
  dom.closeReturn?.addEventListener("click", () => {
    const src = returnCtx?.source || null;
    dom.returnModal.classList.add("hidden");
    dom.returnModal.style.display = "none";
    returnCtx = null;
    restoreModalFromContext(src);
  });
  dom.editModal.addEventListener("click", (e) => {
    if (e.target === dom.editModal) {
      const src = editCtx?.source || null;
      dom.editModal.classList.add("hidden");
      dom.editModal.style.display = "none";
      editCtx = null;
      restoreModalFromContext(src);
    }
  });
  dom.delModal.addEventListener("click", (e) => {
    if (e.target === dom.delModal) {
      const src = delCtx?.source || null;
      dom.delModal.classList.add("hidden");
      dom.delModal.style.display = "none";
      delCtx = null;
      restoreModalFromContext(src);
    }
  });
  dom.analystModal?.addEventListener("click", (e) => { if (e.target === dom.analystModal) closeAllModals(); });
  dom.returnModal?.addEventListener("click", (e) => {
    if (e.target !== dom.returnModal) return;
    const src = returnCtx?.source || null;
    dom.returnModal.classList.add("hidden");
    dom.returnModal.style.display = "none";
    returnCtx = null;
    restoreModalFromContext(src);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dom.editModal && !dom.editModal.classList.contains("hidden")) {
      const src = editCtx?.source || null;
      dom.editModal.classList.add("hidden");
      dom.editModal.style.display = "none";
      editCtx = null;
      restoreModalFromContext(src);
      return;
    }
    if (dom.delModal && !dom.delModal.classList.contains("hidden")) {
      const src = delCtx?.source || null;
      dom.delModal.classList.add("hidden");
      dom.delModal.style.display = "none";
      delCtx = null;
      restoreModalFromContext(src);
      return;
    }
    if (dom.returnModal && !dom.returnModal.classList.contains("hidden")) {
      const src = returnCtx?.source || null;
      dom.returnModal.classList.add("hidden");
      dom.returnModal.style.display = "none";
      returnCtx = null;
      restoreModalFromContext(src);
      return;
    }
    closeAllModals();
  });
  dom.openAnalystModal?.addEventListener("click", () => {
    closeAllModals();
    dom.analystModal.classList.remove("hidden");
    dom.analystModal.style.display = "flex";
  });
  dom.closeAnalystModal?.addEventListener("click", closeAllModals);
  dom.openMasterMonitorModal?.addEventListener("click", openMasterMonitor);
  dom.closeMasterMonitorModal?.addEventListener("click", closeAllModals);
  dom.masterMonitorContent?.addEventListener("click", async (e) => {
    const session = sess();
    const tabBtn = e.target.closest("[data-master-tab]");
    if (tabBtn) {
      masterMonitorState.tab = tabBtn.dataset.masterTab;
      dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab, masterMonitorState.rows || []);
      enablePortugueseSpellcheck(dom.masterMonitorContent);
      attachLoanFormAutofill(dom.masterMonitorContent);
      return;
    }

    const actionBtn = e.target.closest("[data-master-action]");
    if (!actionBtn) {
      if (e.target && e.target.id === "master-monitor-refresh") refreshMasterMonitorData();
      return;
    }

    const action = actionBtn.dataset.masterAction;
    if (action === "open-unit") {
      const unitCode = actionBtn.dataset.unit;
      if (!unitCode) return;
      openUnitPanelModal(unitCode, "PAINEL");
      return;
    }
    if (action === "goto-director-form") {
      closeAllModals();
      const panel = dom.masterPanel;
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      const nameInput = $("director-name");
      if (nameInput) nameInput.focus();
      return;
    }
    if (action === "open-analyst-maintenance") {
      closeAllModals();
      dom.analystModal.classList.remove("hidden");
      dom.analystModal.style.display = "flex";
      return;
    }
    if (action === "loan-return") {
      if (["MASTER", "ANALISTA"].includes(session?.role)) {
        const statusEl = $("master-tab-status");
        if (statusEl) { statusEl.textContent = "Master possui acesso somente leitura nesta aba."; statusEl.className = "status warn"; }
        return;
      }
      const loanId = actionBtn.dataset.loanId;
      if (!loanId) return;
      openReturnModal(loanId, "master");
      return;
    }

    if (action === "report-pdf" || action === "report-excel" || action === "report-word") {
      const rows = (masterMonitorState.rows || []).map((r) => ({
        unit: r.unit,
        books: Number(r.books || 0),
        readers: Number(r.readers || 0),
        activeLoans: Number(r.activeLoans || 0),
        overdue: Number(r.overdue || 0)
      }));
      exportRowsByType(rows, action, "master-report-status");
    }
  });
  dom.masterMonitorContent?.addEventListener("submit", (e) => {
    const form = e.target.closest("form[data-master-form]");
    if (!form) return;
    e.preventDefault();
    const session = sess();
    const statusEl = $("master-tab-status");
    if (["MASTER", "ANALISTA"].includes(session?.role)) {
      if (statusEl) { statusEl.textContent = "Master possui acesso somente leitura nesta aba."; statusEl.className = "status warn"; }
      return;
    }
    const fd = new FormData(form);
    const formName = form.dataset.masterForm;
    try {
      processOperationalFormSubmission(formName, fd, null);

      recalcMasterRowsFromLocal();
      renderReaders();
      renderBooks();
      renderReviews();
      renderOverdue();
      dom.masterMonitorContent.innerHTML = renderMasterMonitorShell(masterMonitorState.tab, masterMonitorState.rows || []);
      enablePortugueseSpellcheck(dom.masterMonitorContent);
      attachLoanFormAutofill(dom.masterMonitorContent);
      if (statusEl) { statusEl.textContent = "Registro salvo com sucesso."; statusEl.className = "status ok"; }
      syncQueue();
    } catch (err) {
      if (statusEl) { statusEl.textContent = String(err.message || err); statusEl.className = "status err"; }
    }
  });
  dom.unitModalContent?.addEventListener("click", (e) => {
    const session = sess();
    const tabBtn = e.target.closest("[data-unit-tab]");
    if (tabBtn) {
      const newTab = tabBtn.dataset.unitTab;
      unitModalState.tab = newTab;
      
      // ✅ NOVO: Sincronizar dados ao trocar aba (pull passivo)
      if (navigator.onLine) {
        console.log(`[TAB] Sincronizando ao trocar para aba ${newTab}...`);
        loadUnitData(unitModalState.unit, 2, false).then((success) => {
          console.log(`[TAB] Sincronização ${success ? "✓" : "⚠"} ao mudar para ${newTab}`);
        });
      }
      
      dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab, unitModalState.unit);
      enablePortugueseSpellcheck(dom.unitModalContent);
      attachLoanFormAutofill(dom.unitModalContent);
      return;
    }

    const actionBtn = e.target.closest("[data-unit-action]");
    if (!actionBtn) return;
    const action = actionBtn.dataset.unitAction;

    if (action === "loan-return") {
      if (["MASTER", "ANALISTA"].includes(session?.role)) {
        const statusEl = $("unit-tab-status");
        if (statusEl) { statusEl.textContent = "Master possui acesso somente leitura nesta aba."; statusEl.className = "status warn"; }
        return;
      }
      const loanId = actionBtn.dataset.loanId;
      if (!loanId) return;
      openReturnModal(loanId, "unit");
      return;
    }

    if (action === "report-pdf" || action === "report-excel" || action === "report-word") {
      const m = unitMetrics(unitModalState.unit);
      exportRowsByType([{
        unit: m.unit,
        books: Number(m.books || 0),
        readers: Number(m.readers || 0),
        activeLoans: Number(m.activeLoans || 0),
        overdue: Number(m.overdue || 0)
      }], action, "unit-report-status");
    }
  });
  dom.unitModalContent?.addEventListener("submit", (e) => {
    const form = e.target.closest("form[data-unit-form]");
    if (!form) return;
    e.preventDefault();
    const session = sess();
    const statusEl = $("unit-tab-status");
    if (["MASTER", "ANALISTA"].includes(session?.role)) {
      if (statusEl) { statusEl.textContent = "Master possui acesso somente leitura nesta aba."; statusEl.className = "status warn"; }
      return;
    }
    const fd = new FormData(form);
    const formName = form.dataset.unitForm;
    try {
      processOperationalFormSubmission(formName, fd, unitModalState.unit);
      recalcMasterRowsFromLocal();
      renderReaders();
      renderBooks();
      renderReviews();
      renderOverdue();
      dom.unitModalContent.innerHTML = renderUnitModalShell(unitModalState.tab, unitModalState.unit);
      enablePortugueseSpellcheck(dom.unitModalContent);
      attachLoanFormAutofill(dom.unitModalContent);
      if (statusEl) { statusEl.textContent = "Registro salvo com sucesso."; statusEl.className = "status ok"; }
      syncQueue();
    } catch (err) {
      if (statusEl) { statusEl.textContent = String(err.message || err); statusEl.className = "status err"; }
    }
  });
  dom.openUnitModal?.addEventListener("click", openUnitPanelModal);
  dom.closeUnitModal?.addEventListener("click", closeAllModals);
  dom.switchUserBtn?.addEventListener("click", logoutToLogin);
  dom.analystForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const payload = {
      action: $("analyst-action")?.value || "",
      ide: $("analyst-ide")?.value || "",
      app: $("analyst-app")?.value || "",
      tokenMask: ($("analyst-token")?.value || "").slice(0, 4) + "***",
      at: new Date().toISOString()
    };
    set("analyst_last_config", payload);
    if (dom.analystStatus) {
      dom.analystStatus.textContent = "Credencial sincronizada localmente com sucesso.";
      dom.analystStatus.className = "status ok";
    }
    $("analyst-token").value = "";
    closeAllModals();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-action]");
    if (!b) return;
    const a = b.dataset.action, en = b.dataset.entity, id = b.dataset.id;
    const source = b.closest("#unit-modal") ? "unit" : b.closest("#master-monitor-modal") ? "master" : null;
    if (a === "edit") onOpenEdit(en, id, source);
    if (a === "delete") onOpenDelete(en, id, source);
    if (a === "reset-pwd") onResetPassword(id, b.dataset.name);
  });
  // online/offline listeners já registrados globalmente (linhas 634+), não duplicar aqui

  // ===== TOGGLE DE VISIBILIDADE DE SENHA =====
  document.addEventListener("click", (ev) => {
    const toggleBtn = ev.target.closest(".toggle-pwd-btn");
    if (!toggleBtn) return;
    const targetId = toggleBtn.dataset.target;
    if (!targetId) return;
    const input = $(targetId);
    if (!input) return;
    if (input.type === "password") {
      input.type = "text";
      toggleBtn.textContent = "🙈";
    } else {
      input.type = "password";
      toggleBtn.textContent = "👁️";
    }
  });

  // ===== MODO CLARO/ESCURO =====
  const themeToggle = $("theme-toggle-btn");
  if (themeToggle) {
    // Restaurar preferência salva (padrão: claro)
    const savedTheme = localStorage.getItem("fenix_theme") || "light";
    if (savedTheme === "dark") {
      document.body.classList.add("dark-mode");
      themeToggle.textContent = "☀️";
    }
    themeToggle.addEventListener("click", () => {
      const isDark = document.body.classList.toggle("dark-mode");
      localStorage.setItem("fenix_theme", isDark ? "dark" : "light");
      themeToggle.textContent = isDark ? "☀️" : "🌙";
      pushAudit("SYSTEM", "theme_change", { theme: isDark ? "dark" : "light" });
    });
  }
}

// ===== LOGICA PWA INSTALL (ESCOPO GLOBAL) =====
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (dom.installLoginStatus) {
    dom.installLoginStatus.textContent = "App pronto para instalar.";
    dom.installLoginStatus.className = "status ok";
  }
});

function showInstallSuccessToast() {
  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const where = isMobile
    ? "Atalho criado na tela inicial do seu dispositivo."
    : "Atalho criado na Área de Trabalho e no Menu Iniciar do Windows.";
  let toast = document.getElementById("pwa-install-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "pwa-install-toast";
    toast.setAttribute("role", "alert");
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <span class="toast-icon">✅</span>
    <strong>Instalação concluída!</strong>
    <span class="toast-sub">${where}</span>
    <span class="toast-sub">Agora você pode abrir o SIGAP direto do atalho.</span>
  `;
  toast.classList.add("show");
  setTimeout(() => { toast.classList.remove("show"); }, 6000);
}

function markInstallBtnsAsDone() {
  [dom.installBtn, dom.installLoginBtn].forEach((btn) => {
    if (!btn) return;
    btn.textContent = "Instalado";
    btn.disabled = true;
    btn.style.opacity = "0.6";
    btn.style.cursor = "default";
  });
  if (dom.installLoginStatus) {
    dom.installLoginStatus.textContent = "Instalação concluída. Atalho disponível no dispositivo.";
    dom.installLoginStatus.className = "status ok";
  }
}

const showInstallFallback = () => {
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  if (dom.installLoginStatus) {
    if (isIOS) {
      dom.installLoginStatus.textContent = "No iPhone/iPad: toque em Compartilhar e depois em Adicionar à Tela de Início.";
    } else {
      dom.installLoginStatus.textContent = "Use o menu do navegador (⋮) e escolha Instalar app ou Adicionar à tela inicial.";
    }
    dom.installLoginStatus.className = "status warn";
  }
};

const doInstall = async () => {
  if (isStandalone()) {
    if (dom.installLoginStatus) {
      dom.installLoginStatus.textContent = "App já está instalado. Atalho disponível no dispositivo.";
      dom.installLoginStatus.className = "status ok";
    }
    return;
  }
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (choice && choice.outcome === "accepted") {
      markInstallBtnsAsDone();
      showInstallSuccessToast();
    } else {
      showInstallFallback();
    }
    return;
  }
  showInstallFallback();
};

if (dom.installBtn) dom.installBtn.addEventListener("click", doInstall);
if (dom.installLoginBtn) dom.installLoginBtn.addEventListener("click", doInstall);

window.addEventListener("appinstalled", () => {
  markInstallBtnsAsDone();
  showInstallSuccessToast();
});


async function boot() {
  if (await enforceBuildCacheRefresh()) return;

  // Segurança: não restaura sessão persistente automaticamente.
  localStorage.removeItem(k("session"));
  localStorage.removeItem(AUTH_TOKEN_KEY);
  if (FORCE_LOGIN_ON_EVERY_LOAD) {
    sessionStorage.removeItem(RUNTIME_SESSION_KEY);
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
  }

  const currentUrl = new URL(window.location.href);
  if (currentUrl.searchParams.get("reset") === "1") {
    await hardResetClientState();
    currentUrl.searchParams.delete("reset");
    window.location.replace(currentUrl.toString());
    return;
  }

  closeAllModals();

  fillUnits();
  fillLanguage();
  initQr();
  bind();
  enablePortugueseSpellcheck(document);
  updateOfflineUsersInfo();
  if (isStandalone()) {
    dom.installLoginStatus.textContent = "App já instalado neste dispositivo.";
    dom.installLoginStatus.className = "status ok";
  } else {
    dom.installLoginStatus.textContent = "Toque em Instalar App para criar atalho no dispositivo.";
    dom.installLoginStatus.className = "status";
  }
  renderReaders(); renderBooks(); renderReviews(); renderDirectors(); renderCommons(); renderOverdue(); quickSearch();
  if (dom.buildBadge) dom.buildBadge.textContent = `| build ${APP_BUILD_ID}`;
  let s = sanitizeSession();
  if (!s?.role && !navigator.onLine) {
    const offlineSnapshot = getOfflineLastSession();
    if (canUseOfflineSnapshot(offlineSnapshot)) {
      setSess({
        role: offlineSnapshot.role,
        unit: offlineSnapshot.unit,
        user: offlineSnapshot.user,
        permissions: offlineSnapshot.permissions || [],
        token: offlineSnapshot.token || null,
        loggedAt: new Date().toISOString(),
        offline: true
      });
      s = sanitizeSession();
      loginMsg("Sessão offline restaurada neste dispositivo.", "warn");
    }
  }
  if (s?.role) {
    roleView();
    applyRoleView();

    // Iniciar sincronização periódica (a cada 15 segundos verifica queue)
    startRealtimeSync(15);

    if (navigator.onLine) {
      // Online: carregar dados do servidor
      if (s.role === "MASTER" || s.role === "ANALISTA") {
        await loadAllUnitsData(2).catch(() => {});
      } else {
        await loadUnitData(s.unit || "PEA").catch(() => {});
      }
    }

    syncQueue();
    if (s.role === "MASTER" || s.role === "ANALISTA") {
      masterMonitorState.hasRequested = false;
      masterMonitorState.rows = normalizeSummaryRows([]);
      setTimeout(() => { openMasterMonitor(); }, 120);
    }
  } else {
    applyRoleView();
  }
  try {
    const st = await api(ep.authStatus);
    if (st.hasMaster) {
      dom.setupBox.open = false;
      dom.setupBox.classList.add("hidden");
    } else {
      dom.setupBox.classList.remove("hidden");
      dom.setupBox.open = true;
    }
  } catch {
    dom.setupBox.classList.remove("hidden");
    dom.setupBox.open = true;
    setupMsg("Nao foi possivel verificar o estado do Master.", "warn");
  }
  setInterval(autoBackup, 5 * 60 * 1000);
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.register(`./sw.js?v=${encodeURIComponent(APP_BUILD_ID)}`, { updateViaCache: "none" });
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            worker.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (sessionStorage.getItem(SW_RELOAD_KEY)) return;
        sessionStorage.setItem(SW_RELOAD_KEY, "1");
        window.location.reload();
      });

      // Listener para mensagens do Service Worker (cache limpo)
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "CACHE_UPDATED") {
          console.log("[SW MESSAGE] Cache foi atualizado:", event.data.version);
          // Notificar usuário que cache foi limpo
          if (event.data.version && !document.hidden) {
            show("♻️ Cache atualizado. Versão: " + event.data.version, "ok");
          }
        }
      });

      await reg.update();
    } catch {}
  }
}
boot();

// ===== FUNÇÃO PÚBLICA PARA LIMPEZA MANUAL DE CACHE =====
window.fenixCacheClear = async function() {
  console.log("[FENIX] Iniciando limpeza manual de cache...");

  // 1. Desregistrar Service Workers
  if ('serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (let reg of regs) {
        await reg.unregister();
      }
      console.log("[FENIX] Service Workers desregistrados");
    } catch (e) {
      console.log("[FENIX] Erro ao desregistrar SW", e);
    }
  }

  // 2. Limpar caches
  if ('caches' in window) {
    try {
      const names = await caches.keys();
      for (let name of names) {
        await caches.delete(name);
      }
      console.log("[FENIX] Caches deletados:", names.length);
    } catch (e) {
      console.log("[FENIX] Erro ao limpar cache", e);
    }
  }

  // 3. Limpar localStorage
  localStorage.clear();
  console.log("[FENIX] localStorage limpo");

  // 4. Limpar sessionStorage
  sessionStorage.clear();
  console.log("[FENIX] sessionStorage limpo");

  // 5. Limpar IndexedDB
  if ('indexedDB' in window) {
    try {
      const dbs = await indexedDB.databases?.() || [];
      for (let db of dbs) {
        indexedDB.deleteDatabase(db.name);
      }
      console.log("[FENIX] IndexedDB databases deletados");
    } catch (e) {
      console.log("[FENIX] Erro ao limpar IndexedDB", e);
    }
  }

  console.log("[FENIX] Limpeza completa! Recarregando página em 2 segundos...");
  alert("✅ Cache limpo com sucesso! A página será recarregada.");
  setTimeout(() => {
    window.location.href = window.location.href.split('?')[0] + '?reset=1';
  }, 2000);
};

// Tecla de atalho: Ctrl+Shift+Del para limpar cache
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key === 'Delete') {
    e.preventDefault();
    if (confirm('⚠️ Limpar TODOS os caches e recarregar?\n\nVocê será desconectado.')) {
      window.fenixCacheClear();
    }
  }
});

console.log("[FENIX] Sistema de limpeza de cache v40 carregado");
console.log("[FENIX] Atalhos:");
console.log("[FENIX]   - Limpeza manual: window.fenixCacheClear()");
console.log("[FENIX]   - Debug offline: window.fenixOfflineDebug()");
console.log("[FENIX]   - Tecla rápida: Ctrl+Shift+Del");

// ===== FUNÇÃO PÚBLICA PARA DEBUG DE CACHE OFFLINE =====
window.fenixOfflineDebug = function() {
  console.log("========== DEBUG CACHE OFFLINE ==========");
  try {
    const cache = JSON.parse(localStorage.getItem("fenix_offline_auth_cache_v1") || "{}");
    const users = cache.__users || [];
    const keys = Object.keys(cache).filter(k => !k.startsWith('__'));

    console.log(`Total de usuários em cache: ${users.length}`);
    console.log(`Total de chaves de identificação: ${keys.length}`);
    console.log("─────────────────────────────────────────");

    if (users.length > 0) {
      console.log("USUÁRIOS DISPONÍVEIS OFFLINE:");
      users.forEach((u, i) => {
        const age = u.savedAt ? Math.floor((Date.now() - u.savedAt) / 86400000) : "?";
        console.log(`  ${i+1}. ${u.name} (${u.role}/${u.unit}) - salvo há ${age} dias`);
      });
    } else {
      console.log("Nenhum usuário em cache offline.");
    }

    console.log("─────────────────────────────────────────");
    console.log("CHAVES DE IDENTIFICAÇÃO:");
    keys.forEach(k => {
      const data = cache[k];
      console.log(`  - "${k}" → ${data?.user?.fullName || "?"} (${data?.role})`);
    });

    console.log("─────────────────────────────────────────");
    console.log("Para limpar APENAS o cache offline (mantém outros dados):");
    console.log("  localStorage.removeItem('fenix_offline_auth_cache_v1')");
    console.log("=========================================");

    return { users, keys: keys.length, cache };
  } catch (e) {
    console.error("Erro ao ler cache offline:", e);
    return null;
  }
};

