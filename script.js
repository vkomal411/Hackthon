const SCRIPT_URL = window.HACKATHON_CONFIG?.SCRIPT_URL || 'PASTE_WEB_APP_URL_HERE';
const USER_TOKEN_KEY = 'hacknova_user_token';

const authShell = document.getElementById('auth-shell');
const dashboardEl = document.getElementById('participant-dashboard');
const portalLead = document.getElementById('portal-lead');

const tabs = [...document.querySelectorAll('[role="tab"]')];
const panels = {
  signup: document.getElementById('panel-signup'),
  login: document.getElementById('panel-login')
};

const signupForm = document.getElementById('signup-form');
const loginForm = document.getElementById('login-form');
const regForm = document.getElementById('registration-form');

const signupError = document.getElementById('signup-error');
const loginError = document.getElementById('login-error');
const closedNotice = document.getElementById('reg-closed-notice');

const signupBtn = document.getElementById('signup-btn');
const loginBtn = document.getElementById('login-btn');
const submitBtn = document.getElementById('submit-btn');

const userDisplayName = document.getElementById('user-display-name');
const userDisplayEmail = document.getElementById('user-display-email');
const statusBadge = document.getElementById('reg-status-badge');
const toastEl = document.getElementById('toast');

let toastTimer;

function toast(message, type = 'success') {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = `toast toast-${type}`;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 5000);
}

/* ==========================================================================
   Accessible Tabs (Create Account / Log In)
   ========================================================================== */

function selectTab(mode, focusInput = false) {
  const isLogin = mode === 'login';
  tabs.forEach((tab) => {
    const active = tab.id === (isLogin ? 'tab-login' : 'tab-signup');
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });

  panels.signup.hidden = isLogin;
  panels.login.hidden = !isLogin;
  signupError.hidden = true;
  loginError.hidden = true;

  if (focusInput) {
    const firstInput = (isLogin ? loginForm : signupForm).querySelector('input:not([tabindex="-1"])');
    firstInput?.focus();
  }
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    selectTab(tab.id === 'tab-login' ? 'login' : 'signup');
  });

  tab.addEventListener('keydown', (ev) => {
    const idx = tabs.indexOf(tab);
    let next = -1;
    if (ev.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (ev.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = tabs.length - 1;
    if (next === -1) return;

    ev.preventDefault();
    tabs[next].focus();
    selectTab(tabs[next].id === 'tab-login' ? 'login' : 'signup');
  });
});

document.querySelectorAll('[data-auth-jump]').forEach((el) => {
  el.addEventListener('click', (ev) => {
    const mode = el.dataset.authJump;
    if (el.tagName === 'BUTTON') {
      ev.preventDefault();
      document.getElementById('portal')?.scrollIntoView({ behavior: 'smooth' });
    }
    selectTab(mode, el.tagName === 'BUTTON');
  });
});

/* Password visibility toggles */
document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.togglePw);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });
});

/* ==========================================================================
   Accessible Validation Sync (:user-invalid + ARIA + Fallback)
   ========================================================================== */

const linkError = (el, shown) => {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
};

const announcer = document.createElement('div');
announcer.setAttribute('aria-live', 'polite');
announcer.classList.add('visually-hidden');
document.body.append(announcer);

let announceTimer;
let announcedField;

const spokenText = (node) => {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute('aria-label')}: `);
  });
  return copy.textContent.replace(/\s+/g, ' ').trim();
};

const announceError = (el) => {
  const error = document.getElementById(el.dataset.error);
  if (!error) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
  clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  announceTimer = setTimeout(() => {
    announcer.textContent = label + spokenText(error);
  }, 500);
};

const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
const dirtyState = new WeakMap();
const flagged = new WeakSet();
const announced = new WeakSet();

const isFieldInvalid = (el) => {
  if (supportsUserInvalid) return el.matches(':user-invalid');
  const state = dirtyState.get(el);
  return Boolean(state?.hasInteracted && state?.hasBlurred && !el.validity.valid);
};

const syncAria = (el, announce = false) => {
  if (!el.matches?.('input, select, textarea') || el.name === 'website' || el.readOnly) return;

  const invalid = isFieldInvalid(el);
  if (!supportsUserInvalid) {
    const state = dirtyState.get(el);
    const interacted = Boolean(state?.hasInteracted && state?.hasBlurred);
    el.classList.toggle('user-invalid-fallback', interacted && !el.validity.valid);
    el.classList.toggle('user-valid-fallback', interacted && el.validity.valid);
  }

  if (invalid) {
    if (announce && !announced.has(el)) {
      announceError(el);
      announced.add(el);
    }
    el.setAttribute('aria-invalid', 'true');
    linkError(el, true);
    flagged.add(el);
  } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
    flagged.delete(el);
    announced.delete(el);
    if (announcedField === el) {
      clearTimeout(announceTimer);
      announcer.textContent = '';
    }
  }
};

[signupForm, loginForm, regForm].forEach((formEl) => {
  formEl.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  formEl.addEventListener('blur', (e) => {
    const state = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
    state.hasBlurred = true;
    dirtyState.set(e.target, state);
    syncAria(e.target, true);
  }, true);

  formEl.addEventListener('input', (e) => {
    const state = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
    state.hasInteracted = true;
    dirtyState.set(e.target, state);
    if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
  });

  formEl.addEventListener('change', (e) => {
    const state = dirtyState.get(e.target) || { hasInteracted: false, hasBlurred: false };
    state.hasInteracted = true;
    state.hasBlurred = true;
    dirtyState.set(e.target, state);
    syncAria(e.target, true);
  }, true);

  formEl.addEventListener('invalid', (e) => {
    dirtyState.set(e.target, { hasInteracted: true, hasBlurred: true });
    announced.add(e.target);
    syncAria(e.target);
  }, true);

  formEl.addEventListener('reset', () => {
    setTimeout(() => {
      [...formEl.elements].forEach((el) => {
        dirtyState.delete(el);
        el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        syncAria(el);
      });
    });
  });
});

/* ==========================================================================
   Session State & API Actions
   ========================================================================== */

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

function setAuthVisibility(loggedIn) {
  document.querySelectorAll('[data-auth-state="guest"]').forEach((el) => {
    el.hidden = loggedIn;
  });
  document.querySelectorAll('[data-auth-state="user"]').forEach((el) => {
    el.hidden = !loggedIn;
  });
  authShell.hidden = loggedIn;
  dashboardEl.hidden = !loggedIn;
}

function applySession(data) {
  const { user, registration, deadlinePassed } = data;
  setAuthVisibility(true);

  portalLead.textContent = 'Manage your hackathon registration below.';
  userDisplayName.textContent = user.name;
  userDisplayEmail.textContent = user.email;

  regForm.reset();
  document.getElementById('reg-name').value = registration?.name || user.name || '';
  document.getElementById('reg-email').value = user.email || '';

  if (registration) {
    document.getElementById('reg-phone').value = registration.phone || '';
    document.getElementById('reg-college').value = registration.college || '';
    document.getElementById('reg-team').value = registration.team || '';
    document.getElementById('reg-size').value = registration.size || '';
    document.getElementById('reg-level').value = registration.level || '';
    document.getElementById('reg-track').value = registration.track || '';
    document.getElementById('reg-diet').value = registration.diet || '';

    statusBadge.textContent = 'Registration Confirmed';
    statusBadge.className = 'status-pill status-confirmed';
    submitBtn.textContent = 'Update Registration';
  } else {
    statusBadge.textContent = 'Not Registered Yet';
    statusBadge.className = 'status-pill status-pending';
    submitBtn.textContent = 'Complete Registration';
  }

  closedNotice.hidden = !deadlinePassed;
  submitBtn.disabled = Boolean(deadlinePassed);
}

function signOut() {
  localStorage.removeItem(USER_TOKEN_KEY);
  setAuthVisibility(false);
  portalLead.textContent = 'Create an account to register your team, or log in to view and update your registration.';
  signupForm.reset();
  loginForm.reset();
  regForm.reset();
  selectTab('login');
}

document.getElementById('nav-logout-btn').addEventListener('click', signOut);
document.getElementById('portal-logout-btn').addEventListener('click', signOut);

const AUTH_ERRORS = {
  missing_url: 'Backend URL is not configured yet. Set SCRIPT_URL in config.js.',
  email_exists: 'An account with this email already exists. Try logging in instead.',
  unauthorized: 'Invalid email or password.',
  rate_limited: 'Too many failed attempts. Wait 5 minutes and try again.',
  invalid: 'Please check your details (password must be at least 8 characters).',
  server: 'Something went wrong on the server. Please try again.'
};

/* Sign Up */
signupForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  signupError.hidden = true;

  signupBtn.disabled = true;
  const originalLabel = signupBtn.textContent;
  signupBtn.textContent = 'Creating account…';

  const data = Object.fromEntries(new FormData(signupForm));
  try {
    const result = await postAction({ action: 'user_signup', ...data });
    if (result.ok && result.token) {
      localStorage.setItem(USER_TOKEN_KEY, result.token);
      applySession(result);
      toast('Account created! Complete your team registration below.', 'success');
    } else {
      signupError.textContent = AUTH_ERRORS[result.error] || 'Could not create account. Please try again.';
      signupError.hidden = false;
    }
  } catch {
    signupError.textContent = 'Network error. Please try again.';
    signupError.hidden = false;
  } finally {
    signupBtn.disabled = false;
    signupBtn.textContent = originalLabel;
  }
});

/* Log In */
loginForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  loginError.hidden = true;

  loginBtn.disabled = true;
  const originalLabel = loginBtn.textContent;
  loginBtn.textContent = 'Signing in…';

  const data = Object.fromEntries(new FormData(loginForm));
  try {
    const result = await postAction({ action: 'user_login', ...data });
    if (result.ok && result.token) {
      localStorage.setItem(USER_TOKEN_KEY, result.token);
      applySession(result);
      toast('Welcome back!', 'success');
    } else {
      loginError.textContent = AUTH_ERRORS[result.error] || 'Sign in failed. Please try again.';
      loginError.hidden = false;
    }
  } catch {
    loginError.textContent = 'Network error. Please try again.';
    loginError.hidden = false;
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = originalLabel;
  }
});

/* Event Registration / Update */
regForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const token = localStorage.getItem(USER_TOKEN_KEY);
  if (!token) {
    signOut();
    toast('Please log in again.', 'error');
    return;
  }

  submitBtn.disabled = true;
  const originalLabel = submitBtn.textContent;
  submitBtn.textContent = 'Saving…';

  const data = Object.fromEntries(new FormData(regForm));
  try {
    const result = await postAction({ action: 'user_register', token, ...data });
    if (result.ok) {
      statusBadge.textContent = 'Registration Confirmed';
      statusBadge.className = 'status-pill status-confirmed';
      submitBtn.textContent = 'Update Registration';
      userDisplayName.textContent = result.registration?.name || userDisplayName.textContent;
      toast(
        result.updated
          ? 'Registration updated!'
          : 'Registered! See you at the hackathon.',
        'success'
      );
    } else if (result.error === 'unauthorized') {
      signOut();
      toast('Session expired. Please log in again.', 'error');
    } else {
      const messages = {
        missing_url: 'Backend URL is not configured yet. Set SCRIPT_URL in config.js.',
        closed: 'Registration is closed.',
        invalid: 'Please check the form and try again.'
      };
      toast(messages[result.error] || 'Something went wrong. Please try again.', 'error');
      submitBtn.textContent = originalLabel;
    }
  } catch {
    toast('Network error. Please try again.', 'error');
    submitBtn.textContent = originalLabel;
  } finally {
    submitBtn.disabled = !closedNotice.hidden;
  }
});

/* Restore active participant session on load */
(async () => {
  const token = localStorage.getItem(USER_TOKEN_KEY);
  if (!token) return;
  try {
    const result = await postAction({ action: 'user_profile', token });
    if (result.ok && result.user) {
      applySession(result);
    } else if (result.error === 'unauthorized') {
      localStorage.removeItem(USER_TOKEN_KEY);
    }
  } catch {
    // Offline or unconfigured; stay on guest view
  }
})();
