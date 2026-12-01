/**
 * Hackathon Dual-Mode Backend Engine
 * Supports:
 * 1. Live Mode: Google Apps Script Web App (backed by Google Sheets)
 * 2. Demo Mode: Local Storage Emulation (offline / zero-configuration testing)
 */

(function () {
  const STORAGE_KEYS = {
    URL_OVERRIDE: 'hacknova_script_url',
    CONFIG_SNAPSHOT: 'hacknova_config_snapshot',
    MODE_OVERRIDE: 'hacknova_mode_override',
    USERS: 'hacknova_mock_users',
    REGISTRATIONS: 'hacknova_mock_registrations',
    ACTIVE_USER_TOKEN: 'hacknova_user_token',
    ACTIVE_ADMIN_TOKEN: 'hacknova_admin_token'
  };

  const DEFAULT_SEED_REGISTRATIONS = [
    {
      timestamp: new Date(Date.now() - 3600000 * 36).toISOString(),
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      phone: '+91 98765 43210',
      college: 'IIT Madras',
      team: 'CyberPulse',
      size: 4,
      level: 'Advanced',
      track: 'AI/ML',
      diet: 'Vegetarian'
    },
    {
      timestamp: new Date(Date.now() - 3600000 * 18).toISOString(),
      name: 'Priya Patel',
      email: 'priya@example.com',
      phone: '+91 98123 45678',
      college: 'BITS Pilani',
      team: 'NovaVision',
      size: 3,
      level: 'Intermediate',
      track: 'Web',
      diet: 'None'
    },
    {
      timestamp: new Date(Date.now() - 3600000 * 6).toISOString(),
      name: 'Rohan Verma',
      email: 'rohan@example.com',
      phone: '+91 97654 32109',
      college: 'NIT Trichy',
      team: 'QuantumByte',
      size: 2,
      level: 'Beginner',
      track: 'Mobile',
      diet: 'Vegan'
    }
  ];

  const DEFAULT_SEED_USERS = [
    { email: 'aarav@example.com', name: 'Aarav Sharma', password: 'password123' },
    { email: 'priya@example.com', name: 'Priya Patel', password: 'password123' },
    { email: 'rohan@example.com', name: 'Rohan Verma', password: 'password123' }
  ];

  function getConfiguredUrl() {
    const configUrl = window.HACKATHON_CONFIG?.SCRIPT_URL;
    if (configUrl && configUrl.trim().startsWith('http') && configUrl !== 'PASTE_WEB_APP_URL_HERE') {
      return configUrl.trim();
    }
    return null;
  }

  function getRawScriptUrl() {
    const configUrl = getConfiguredUrl();
    const override = localStorage.getItem(STORAGE_KEYS.URL_OVERRIDE);
    const snapshot = localStorage.getItem(STORAGE_KEYS.CONFIG_SNAPSHOT);

    if (configUrl && snapshot !== configUrl && override) {
      // Clear stale localStorage override when config.js is updated
      localStorage.removeItem(STORAGE_KEYS.URL_OVERRIDE);
    } else if (override && override.trim().startsWith('http')) {
      return override.trim();
    }

    return configUrl;
  }

  function isDemoMode() {
    if (window.HACKATHON_CONFIG?.DEMO_MODE === true) return true;
    if (localStorage.getItem(STORAGE_KEYS.MODE_OVERRIDE) === 'demo') return true;
    if (window.HACKATHON_CONFIG?.DEMO_MODE === false && getRawScriptUrl()) return false;
    return !getRawScriptUrl();
  }

  /* --------------------------------------------------------------------------
     Mock Database Helpers
     -------------------------------------------------------------------------- */
  function getMockRegistrations() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.REGISTRATIONS);
      if (!data) {
        localStorage.setItem(STORAGE_KEYS.REGISTRATIONS, JSON.stringify(DEFAULT_SEED_REGISTRATIONS));
        return [...DEFAULT_SEED_REGISTRATIONS];
      }
      return JSON.parse(data) || [];
    } catch {
      return [...DEFAULT_SEED_REGISTRATIONS];
    }
  }

  function saveMockRegistrations(rows) {
    localStorage.setItem(STORAGE_KEYS.REGISTRATIONS, JSON.stringify(rows));
  }

  function getMockUsers() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USERS);
      if (!data) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_SEED_USERS));
        return [...DEFAULT_SEED_USERS];
      }
      return JSON.parse(data) || [];
    } catch {
      return [...DEFAULT_SEED_USERS];
    }
  }

  function saveMockUsers(users) {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }

  function computeStats(rows) {
    let totalParticipants = 0;
    const tracks = {};
    const levels = {};
    for (const r of rows) {
      const size = Number(r.size) || 0;
      totalParticipants += size;
      const track = r.track || 'Unspecified';
      const level = r.level || 'Unspecified';
      tracks[track] = (tracks[track] || 0) + 1;
      levels[level] = (levels[level] || 0) + 1;
    }
    return {
      teams: rows.length,
      participants: totalParticipants,
      users: getMockUsers().length,
      tracks,
      levels
    };
  }

  /* --------------------------------------------------------------------------
     Mock API Handler
     -------------------------------------------------------------------------- */
  async function handleMockAction(d) {
    // Artificial 250ms network delay for realistic UI state handling
    await new Promise((resolve) => setTimeout(resolve, 250));

    switch (d.action) {
      case 'user_signup': {
        if (d.website) return { ok: true }; // honeypot
        const name = String(d.name || '').trim();
        const email = String(d.email || '').trim().toLowerCase();
        const password = String(d.password || '');

        if (!name || !email || password.length < 8) {
          return { ok: false, error: 'invalid' };
        }

        const users = getMockUsers();
        if (users.some((u) => u.email.toLowerCase() === email)) {
          return { ok: false, error: 'email_exists' };
        }

        users.push({ name, email, password, createdAt: new Date().toISOString() });
        saveMockUsers(users);

        const token = `mock-token-${btoa(email)}-${Date.now()}`;
        const registrations = getMockRegistrations();
        const userReg = registrations.find((r) => r.email.toLowerCase() === email) || null;

        return {
          ok: true,
          token,
          user: { name, email },
          registration: userReg,
          deadlinePassed: false
        };
      }

      case 'user_login': {
        const email = String(d.email || '').trim().toLowerCase();
        const password = String(d.password || '');

        if (!email || !password) {
          return { ok: false, error: 'unauthorized' };
        }

        const users = getMockUsers();
        let user = users.find((u) => u.email.toLowerCase() === email);

        if (!user) {
          // If in demo mode and user doesn't exist, create automatically for effortless testing
          user = { name: email.split('@')[0], email, password, createdAt: new Date().toISOString() };
          users.push(user);
          saveMockUsers(users);
        } else if (user.password && user.password !== password) {
          return { ok: false, error: 'unauthorized' };
        }

        const token = `mock-token-${btoa(email)}-${Date.now()}`;
        const registrations = getMockRegistrations();
        const userReg = registrations.find((r) => r.email.toLowerCase() === email) || null;

        return {
          ok: true,
          token,
          user: { name: user.name, email: user.email },
          registration: userReg,
          deadlinePassed: false
        };
      }

      case 'user_profile': {
        const token = String(d.token || '');
        if (!token.startsWith('mock-token-')) {
          return { ok: false, error: 'unauthorized' };
        }
        try {
          const emailB64 = token.split('-')[2];
          const email = atob(emailB64).toLowerCase();
          const users = getMockUsers();
          const user = users.find((u) => u.email.toLowerCase() === email);
          if (!user) return { ok: false, error: 'unauthorized' };

          const registrations = getMockRegistrations();
          const userReg = registrations.find((r) => r.email.toLowerCase() === email) || null;

          return {
            ok: true,
            user: { name: user.name, email: user.email },
            registration: userReg,
            deadlinePassed: false
          };
        } catch {
          return { ok: false, error: 'unauthorized' };
        }
      }

      case 'user_register': {
        if (d.website) return { ok: true };
        const token = String(d.token || '');
        let email = '';
        try {
          email = atob(token.split('-')[2]).toLowerCase();
        } catch {
          return { ok: false, error: 'unauthorized' };
        }

        const name = String(d.name || '').trim();
        const phone = String(d.phone || '').trim();
        const college = String(d.college || '').trim();
        const team = String(d.team || '').trim();
        const size = Number(d.size);
        const level = String(d.level || '').trim();
        const track = String(d.track || '').trim();
        const diet = String(d.diet || '').trim();

        if (!phone || !college || !team || !level || !Number.isInteger(size) || size < 1 || size > 5) {
          return { ok: false, error: 'invalid' };
        }

        const rows = getMockRegistrations();
        const existingIdx = rows.findIndex((r) => r.email.toLowerCase() === email);
        const now = new Date().toISOString();

        const updatedRow = {
          timestamp: existingIdx >= 0 ? rows[existingIdx].timestamp : now,
          name: name || email.split('@')[0],
          email,
          phone,
          college,
          team,
          size,
          level,
          track,
          diet
        };

        if (existingIdx >= 0) {
          rows[existingIdx] = updatedRow;
        } else {
          rows.unshift(updatedRow);
        }

        saveMockRegistrations(rows);

        return {
          ok: true,
          updated: existingIdx >= 0,
          registration: updatedRow
        };
      }

      case 'admin_login': {
        const username = String(d.username || '').trim().toLowerCase();
        const password = String(d.password || '');

        // In demo mode, accept any non-empty username/password, or recommended defaults
        if (!username || !password) {
          return { ok: false, error: 'unauthorized' };
        }

        const rows = getMockRegistrations();
        const stats = computeStats(rows);

        return {
          ok: true,
          token: 'demo-admin-token-authenticated',
          rows,
          stats
        };
      }

      case 'admin_data': {
        const token = String(d.token || '');
        if (!token.startsWith('demo-admin-token')) {
          return { ok: false, error: 'unauthorized' };
        }

        const rows = getMockRegistrations();
        const stats = computeStats(rows);

        return {
          ok: true,
          rows,
          stats
        };
      }

      default:
        return { ok: false, error: 'invalid' };
    }
  }

  /* --------------------------------------------------------------------------
     Live API Handler
     -------------------------------------------------------------------------- */
  async function handleLiveAction(payload, scriptUrl) {
    try {
      const res = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (err) {
      console.error('Apps Script Network Error:', err);
      return { ok: false, error: 'server', details: err.message };
    }
  }

  /* --------------------------------------------------------------------------
     Public API
     -------------------------------------------------------------------------- */
  window.HackathonBackend = {
    isDemoMode,
    getScriptUrl: getRawScriptUrl,

    async postAction(payload) {
      if (isDemoMode()) {
        return handleMockAction(payload);
      }
      const scriptUrl = getRawScriptUrl();
      if (!scriptUrl) {
        return { ok: false, error: 'missing_url' };
      }
      return handleLiveAction(payload, scriptUrl);
    },

    saveScriptUrl(url) {
      const trimmed = (url || '').trim();
      localStorage.removeItem(STORAGE_KEYS.MODE_OVERRIDE);
      if (!trimmed || trimmed === 'PASTE_WEB_APP_URL_HERE') {
        localStorage.removeItem(STORAGE_KEYS.URL_OVERRIDE);
        localStorage.removeItem(STORAGE_KEYS.CONFIG_SNAPSHOT);
      } else {
        localStorage.setItem(STORAGE_KEYS.URL_OVERRIDE, trimmed);
        localStorage.setItem(STORAGE_KEYS.CONFIG_SNAPSHOT, getConfiguredUrl() || '');
      }
      window.location.reload();
    },

    resetToDemo() {
      localStorage.removeItem(STORAGE_KEYS.URL_OVERRIDE);
      localStorage.removeItem(STORAGE_KEYS.CONFIG_SNAPSHOT);
      localStorage.setItem(STORAGE_KEYS.MODE_OVERRIDE, 'demo');
      localStorage.setItem(STORAGE_KEYS.REGISTRATIONS, JSON.stringify(DEFAULT_SEED_REGISTRATIONS));
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_SEED_USERS));
      window.location.reload();
    },

    /* UI Injections: Mode Banner & Setup Guide Modal */
    initUI() {
      if (typeof document === 'undefined' || !document.createElement || !document.body) {
        return;
      }
      // 1. Insert Banner
      const isDemo = isDemoMode();
      if (!isDemo) {
        return;
      }
      const currentUrl = getRawScriptUrl() || '';

      const banner = document.createElement('div');
      banner.id = 'backend-mode-banner';
      banner.className = `backend-mode-banner ${isDemo ? 'banner-demo' : 'banner-live'}`;
      banner.setAttribute('role', 'region');
      banner.setAttribute('aria-label', 'Backend connection status');

      banner.innerHTML = `
        <div class="container banner-inner">
          <div class="banner-status">
            <span class="status-indicator-pill ${isDemo ? 'pill-demo' : 'pill-live'}">
              ${isDemo ? '⚡ DEMO MODE' : '● LIVE CONNECTED'}
            </span>
            <span class="banner-message">
              ${
                isDemo
                  ? 'Running locally via browser storage. Registrations work right away!'
                  : 'Connected to live Google Apps Script backend.'
              }
            </span>
          </div>
          <button type="button" class="btn-backend-settings" id="open-backend-modal-btn">
            ${isDemo ? 'Connect Google Sheets ⚙️' : 'Backend Settings ⚙️'}
          </button>
        </div>
      `;

      document.body.prepend(banner);

      // 2. Insert Demo Admin Login Hint on admin page if demo mode
      const adminLoginForm = document.getElementById('login-form');
      const isAdminPage = window.location.pathname.includes('admin') || document.getElementById('dashboard-view');
      if (isAdminPage && isDemo && adminLoginForm) {
        const hint = document.createElement('div');
        hint.className = 'demo-admin-hint';
        hint.innerHTML = `
          <strong>⚡ Demo Mode Active:</strong> You can sign in using:<br>
          Username: <code>admin@hacknova.example.com</code><br>
          Password: <code>admin123</code> (or any password in demo mode)
        `;
        adminLoginForm.prepend(hint);
      }

      // 3. Insert Setup Modal Dialog
      const modal = document.createElement('dialog');
      modal.id = 'backend-setup-modal';
      modal.className = 'backend-setup-modal';
      modal.innerHTML = `
        <div class="modal-card">
          <div class="modal-header">
            <h3>Google Sheets Backend Configuration</h3>
            <button type="button" class="btn-modal-close" id="close-backend-modal-btn" aria-label="Close dialog">&times;</button>
          </div>
          <div class="modal-body">
            <div class="current-mode-box ${isDemo ? 'box-demo' : 'box-live'}">
              <strong>Active Mode:</strong>
              <span>${isDemo ? 'Demo Mode (Offline / Browser Storage)' : 'Live Mode (Google Sheets)'}</span>
            </div>

            <div class="setup-steps">
              <h4>How to connect your live Google Sheet (Free):</h4>
              <ol class="steps-list">
                <li>Create a blank Google Sheet at <a href="https://sheets.new" target="_blank" rel="noopener">sheets.new</a>.</li>
                <li>Go to <strong>Extensions &rarr; Apps Script</strong>.</li>
                <li>Copy all code from <code>Code.gs</code> and paste it into the editor.</li>
                <li>Set organizer credentials in Apps Script: <strong>Project Settings (gear icon) &rarr; Script properties &rarr; Add</strong> <code>ADMIN_USER</code> and <code>ADMIN_PASSWORD</code>.</li>
                <li>Click <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as: <em>Me</em>, Access: <em>Anyone</em>).</li>
                <li>Copy your Web App URL and paste it below or in <code>config.js</code>.</li>
              </ol>
            </div>

            <form id="backend-url-form" class="backend-url-form">
              <label for="backend-url-input">Google Apps Script Web App URL:</label>
              <input
                type="url"
                id="backend-url-input"
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                value="${currentUrl}"
              >
              <div id="url-test-feedback" class="url-test-feedback" hidden></div>
              <div class="modal-actions">
                <button type="submit" class="btn btn-primary" id="btn-save-url">Save &amp; Connect</button>
                <button type="button" class="btn btn-outline" id="btn-test-url">Test Connection</button>
                <button type="button" class="btn btn-link-danger" id="btn-reset-demo">Reset to Demo Mode</button>
              </div>
            </form>
          </div>
        </div>
      `;

      document.body.append(modal);

      // Event handlers for modal
      const openBtn = document.getElementById('open-backend-modal-btn');
      const closeBtn = document.getElementById('close-backend-modal-btn');
      const urlForm = document.getElementById('backend-url-form');
      const urlInput = document.getElementById('backend-url-input');
      const testBtn = document.getElementById('btn-test-url');
      const resetBtn = document.getElementById('btn-reset-demo');
      const feedback = document.getElementById('url-test-feedback');

      openBtn?.addEventListener('click', () => {
        feedback.hidden = true;
        modal.showModal();
      });

      closeBtn?.addEventListener('click', () => modal.close());

      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.close();
      });

      urlForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const url = urlInput.value.trim();
        if (url && !url.startsWith('https://script.google.com/')) {
          feedback.textContent = 'Please enter a valid Google Apps Script Web App URL starting with https://script.google.com/';
          feedback.className = 'url-test-feedback error';
          feedback.hidden = false;
          return;
        }
        window.HackathonBackend.saveScriptUrl(url);
      });

      testBtn?.addEventListener('click', async () => {
        let url = urlInput.value.trim();
        if (!url || !url.startsWith('http')) {
          feedback.textContent = 'Please enter a URL first.';
          feedback.className = 'url-test-feedback error';
          feedback.hidden = false;
          return;
        }

        // Check common URL mistakes
        if (url.includes('/edit')) {
          feedback.innerHTML = '⚠️ <strong>Wrong URL:</strong> You pasted the Apps Script editor URL. You must click <strong>Deploy &rarr; Manage deployments</strong> and copy the <strong>Web app URL</strong> (ending in <code>/exec</code>).';
          feedback.className = 'url-test-feedback error';
          feedback.hidden = false;
          return;
        }

        if (url.endsWith('/dev')) {
          feedback.innerHTML = '⚠️ <strong>Notice:</strong> Your URL ends in <code>/dev</code> (Development mode, requires Google sign-in). Auto-converting to <code>/exec</code>...';
          url = url.replace(/\/dev$/, '/exec');
          urlInput.value = url;
        }

        testBtn.disabled = true;
        feedback.textContent = 'Testing connection to Google Apps Script…';
        feedback.className = 'url-test-feedback info';
        feedback.hidden = false;

        try {
          // Attempt POST ping
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'ping' })
          });
          const json = await res.json();
          feedback.innerHTML = '✅ <strong>Connection successful!</strong> Your Google Sheet backend is live and ready.';
          feedback.className = 'url-test-feedback success';
        } catch (err) {
          // If POST fails, try GET fallback to see if doGet responds
          try {
            const getRes = await fetch(url);
            const getJson = await getRes.json();
            feedback.innerHTML = '✅ <strong>Connection successful!</strong> Your Google Sheet backend is responding.';
            feedback.className = 'url-test-feedback success';
            return;
          } catch {}

          feedback.innerHTML = `
            ❌ <strong>Could not connect to Google Apps Script.</strong><br><br>
            Please check these 3 common causes:<br>
            <strong>1. Access setting:</strong> In Apps Script, click <em>Deploy &rarr; Manage deployments &rarr; Edit</em>. Ensure <strong>Who has access</strong> is set to <strong>Anyone</strong> (not "Only myself").<br>
            <strong>2. Execute as:</strong> Must be set to <strong>Me (your email)</strong>.<br>
            <strong>3. URL ending:</strong> URL must end with <code>/exec</code> (e.g., <code>https://script.google.com/macros/s/.../exec</code>).
          `;
          feedback.className = 'url-test-feedback error';
        } finally {
          testBtn.disabled = false;
        }
      });

      resetBtn?.addEventListener('click', () => {
        if (confirm('Reset to offline Demo Mode with sample data?')) {
          window.HackathonBackend.resetToDemo();
        }
      });
    }
  };

  // Auto-init UI when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.HackathonBackend.initUI());
  } else {
    window.HackathonBackend.initUI();
  }
})();
