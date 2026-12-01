const SCRIPT_URL = window.HACKATHON_CONFIG?.SCRIPT_URL || 'PASTE_WEB_APP_URL_HERE';
const TOKEN_KEY = 'hacknova_admin_token';

const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const loginBtn = document.getElementById('login-btn');
const loginError = document.getElementById('login-error');
const userInput = document.getElementById('admin-user');
const passwordInput = document.getElementById('admin-password');
const togglePwBtn = document.getElementById('toggle-password');
const logoutBtn = document.getElementById('logout-btn');
const refreshBtn = document.getElementById('refresh-btn');
const exportBtn = document.getElementById('export-btn');
const searchInput = document.getElementById('search-input');
const tbody = document.getElementById('registrations-body');
const rowCountEl = document.getElementById('row-count');
const summaryEl = document.getElementById('dashboard-summary');
const toastEl = document.getElementById('toast');

let allRows = [];
let toastTimer;

function toast(message, type = 'success') {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = `toast toast-${type}`;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 4500);
}

function showLoginError(message) {
  loginError.textContent = message;
  loginError.hidden = !message;
}

function topKey(counts) {
  let best = '—';
  let max = 0;
  for (const [k, v] of Object.entries(counts || {})) {
    if (v > max) {
      max = v;
      best = `${k} (${v})`;
    }
  }
  return best;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderTable(rows) {
  tbody.textContent = '';

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 10;
    td.className = 'empty-row';
    td.textContent = allRows.length
      ? 'No registrations match your filter.'
      : 'No registrations yet.';
    tr.append(td);
    tbody.append(tr);
    rowCountEl.textContent = `Showing 0 of ${allRows.length}`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const r of rows) {
    const tr = document.createElement('tr');

    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = r.name || '—';
    tr.append(th);

    const cells = [
      r.team || '—',
      String(r.size ?? '—'),
      r.email || '—',
      r.phone || '—',
      r.college || '—',
      r.level || '—',
      r.track || '—',
      r.diet || '—',
      formatDate(r.timestamp)
    ];

    for (const val of cells) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.append(td);
    }

    fragment.append(tr);
  }

  tbody.append(fragment);
  rowCountEl.textContent = `Showing ${rows.length} of ${allRows.length}`;
}

function applyFilter() {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    renderTable(allRows);
    return;
  }
  const filtered = allRows.filter((r) =>
    [r.name, r.team, r.email, r.college, r.track, r.level]
      .some((v) => String(v || '').toLowerCase().includes(q))
  );
  renderTable(filtered);
}

function renderDashboard(data) {
  allRows = Array.isArray(data.rows) ? data.rows : [];
  const stats = data.stats || {};

  document.getElementById('stat-teams').textContent = String(stats.teams ?? allRows.length);
  document.getElementById('stat-participants').textContent = String(stats.participants ?? 0);
  document.getElementById('stat-track').textContent = topKey(stats.tracks);
  document.getElementById('stat-level').textContent = topKey(stats.levels);

  summaryEl.textContent = `Last updated ${new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  })}`;

  loginView.hidden = true;
  dashboardView.hidden = false;
  logoutBtn.hidden = false;
  applyFilter();
}

function switchToLogin(message = '') {
  sessionStorage.removeItem(TOKEN_KEY);
  allRows = [];
  dashboardView.hidden = true;
  logoutBtn.hidden = true;
  loginView.hidden = false;
  showLoginError(message);
}

async function postAction(payload) {
  if (window.HackathonBackend) {
    return window.HackathonBackend.postAction(payload);
  }
  const url = window.HACKATHON_CONFIG?.SCRIPT_URL || SCRIPT_URL;
  if (!url || url === 'PASTE_WEB_APP_URL_HERE' || !url.startsWith('http')) {
    return { ok: false, error: 'missing_url' };
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

const ERROR_MESSAGES = {
  missing_url: 'Backend URL is not configured yet. Set SCRIPT_URL in config.js.',
  not_configured: 'Admin credentials are not set in Google Apps Script (Script Properties). See README.md.',
  unauthorized: 'Invalid username or password.',
  rate_limited: 'Too many failed sign-in attempts. Wait 5 minutes and try again.'
};

togglePwBtn.addEventListener('click', () => {
  const show = passwordInput.type === 'password';
  passwordInput.type = show ? 'text' : 'password';
  togglePwBtn.textContent = show ? 'Hide' : 'Show';
  togglePwBtn.setAttribute('aria-pressed', String(show));
  togglePwBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

loginForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  showLoginError('');

  loginBtn.disabled = true;
  const originalLabel = loginBtn.textContent;
  loginBtn.textContent = 'Signing in…';

  try {
    const result = await postAction({
      action: 'admin_login',
      username: userInput.value.trim(),
      password: passwordInput.value
    });

    if (result.ok && result.token) {
      sessionStorage.setItem(TOKEN_KEY, result.token);
      passwordInput.value = '';
      renderDashboard(result);
    } else {
      showLoginError(ERROR_MESSAGES[result.error] || 'Sign in failed. Please try again.');
    }
  } catch (err) {
    showLoginError('Network error. Could not reach Google Apps Script.');
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = originalLabel;
  }
});

async function refreshData() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) {
    switchToLogin();
    return;
  }

  refreshBtn.disabled = true;
  try {
    const result = await postAction({ action: 'admin_data', token });
    if (result.ok) {
      renderDashboard(result);
      toast('Registrations refreshed.', 'success');
    } else if (result.error === 'unauthorized') {
      switchToLogin('Session expired. Please sign in again.');
    } else {
      toast('Could not refresh registrations.', 'error');
    }
  } catch (err) {
    toast('Network error while refreshing.', 'error');
  } finally {
    refreshBtn.disabled = false;
  }
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function exportCsv() {
  if (!allRows.length) {
    toast('No registrations to export.', 'error');
    return;
  }

  const headers = [
    'Timestamp', 'Full Name', 'Email', 'Phone',
    'College', 'Team Name', 'Team Size', 'Experience', 'Track', 'Diet'
  ];
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...allRows.map((r) => [
      r.timestamp, r.name, r.email, r.phone,
      r.college, r.team, r.size, r.level, r.track, r.diet
    ].map(escapeCsvCell).join(','))
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

refreshBtn.addEventListener('click', refreshData);
exportBtn.addEventListener('click', exportCsv);
searchInput.addEventListener('input', applyFilter);

logoutBtn.addEventListener('click', () => {
  switchToLogin();
  userInput.focus();
});

// Restore an active session on reload if token is still valid
(async () => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    const result = await postAction({ action: 'admin_data', token });
    if (result.ok) {
      renderDashboard(result);
    } else {
      switchToLogin();
    }
  } catch {
    // Keep user on login screen if offline/unconfigured
  }
})();
