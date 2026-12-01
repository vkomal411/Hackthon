/**
 * Google Apps Script Backend for Hackathon User Auth, Registration & Organizer Admin
 *
 * Setup:
 * 1. Create a Google Sheet (tabs "Users" and "Registrations" are auto-created if missing).
 *    Registrations columns (A1:J1):
 *    Timestamp | Full Name | Email | Phone | College | Team Name | Team Size | Experience | Track | Diet
 * 2. Open Extensions -> Apps Script, paste this file, and save.
 * 3. Update REG_DEADLINE below to your real registration deadline.
 * 4. Set Admin Credentials privately in Apps Script (NEVER in GitHub):
 *    Project Settings (gear icon) -> Script properties -> Add script property:
 *      - ADMIN_USER     : your organizer username or email
 *      - ADMIN_PASSWORD : a strong organizer password
 * 5. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * 6. Copy the Web app URL into config.js (SCRIPT_URL).
 */

const USERS_SHEET = 'Users';
const REG_SHEET = 'Registrations';
const REG_DEADLINE = new Date('2026-12-31T23:59:59+05:30'); // TODO: set your real deadline (IST)

const USER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const ADMIN_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;     // 2 hours
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 300; // 5 minutes
const HASH_ROUNDS = 500;

function doGet(e) {
  return out({ ok: true, status: 'online', message: 'Hackathon Backend API is active.' });
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return out({ ok: false, error: 'invalid' });
  }

  switch (d.action) {
    case 'ping':          return out({ ok: true, status: 'pong' });
    case 'user_signup':   return handleUserSignup(d);
    case 'user_login':    return handleUserLogin(d);
    case 'user_profile':  return handleUserProfile(d);
    case 'user_register': return handleUserRegister(d);
    case 'admin_login':   return handleAdminLogin(d);
    case 'admin_data':    return handleAdminData(d);
    default:              return out({ ok: false, error: 'invalid' });
  }
}

/* ==========================================================================
   Participant Accounts & Registration
   ========================================================================== */

function handleUserSignup(d) {
  if (d.website) return out({ ok: true }); // honeypot

  const name = String(d.name || '').trim();
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');

  if (!name || !isValidEmail(email) || password.length < 8 || password.length > 128) {
    return out({ ok: false, error: 'invalid' });
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const usersSheet = getOrCreateUsersSheet();
    if (findUserByEmail(usersSheet, email)) {
      return out({ ok: false, error: 'email_exists' });
    }

    const salt = Utilities.getUuid();
    const hash = hashPassword(password, salt);
    usersSheet.appendRow([new Date(), email, name, salt, hash]);

    const props = PropertiesService.getScriptProperties();
    const key = getOrCreateKey(props, 'USER_SIGNING_KEY');
    const token = createSignedToken({ role: 'user', email: email }, key, USER_TOKEN_TTL_MS);
    const registration = findRegistrationByEmail(getOrCreateRegSheet(), email);

    return out({
      ok: true,
      token: token,
      user: { name: name, email: email },
      registration: registration,
      deadlinePassed: new Date() > REG_DEADLINE
    });
  } catch (err) {
    return out({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function handleUserLogin(d) {
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');
  if (!isValidEmail(email) || !password) {
    return out({ ok: false, error: 'unauthorized' });
  }

  const cache = CacheService.getScriptCache();
  const rateKey = 'user_fail_' + Utilities.base64EncodeWebSafe(email).slice(0, 40);
  const attempts = Number(cache.get(rateKey) || 0);
  if (attempts >= MAX_LOGIN_ATTEMPTS) {
    return out({ ok: false, error: 'rate_limited' });
  }

  const usersSheet = getOrCreateUsersSheet();
  const user = findUserByEmail(usersSheet, email);
  if (!user) {
    cache.put(rateKey, String(attempts + 1), LOCKOUT_SECONDS);
    return out({ ok: false, error: 'unauthorized' });
  }

  const computed = hashPassword(password, user.salt);
  if (!safeEqual(computed, user.hash)) {
    cache.put(rateKey, String(attempts + 1), LOCKOUT_SECONDS);
    return out({ ok: false, error: 'unauthorized' });
  }

  cache.remove(rateKey);
  const props = PropertiesService.getScriptProperties();
  const key = getOrCreateKey(props, 'USER_SIGNING_KEY');
  const token = createSignedToken({ role: 'user', email: user.email }, key, USER_TOKEN_TTL_MS);
  const registration = findRegistrationByEmail(getOrCreateRegSheet(), user.email);

  return out({
    ok: true,
    token: token,
    user: { name: user.name, email: user.email },
    registration: registration,
    deadlinePassed: new Date() > REG_DEADLINE
  });
}

function handleUserProfile(d) {
  const payload = verifyUserRequest(d.token);
  if (!payload) return out({ ok: false, error: 'unauthorized' });

  const user = findUserByEmail(getOrCreateUsersSheet(), payload.email);
  if (!user) return out({ ok: false, error: 'unauthorized' });

  const registration = findRegistrationByEmail(getOrCreateRegSheet(), user.email);
  return out({
    ok: true,
    user: { name: user.name, email: user.email },
    registration: registration,
    deadlinePassed: new Date() > REG_DEADLINE
  });
}

function handleUserRegister(d) {
  const payload = verifyUserRequest(d.token);
  if (!payload) return out({ ok: false, error: 'unauthorized' });
  if (d.website) return out({ ok: true }); // honeypot
  if (new Date() > REG_DEADLINE) return out({ ok: false, error: 'closed' });

  const phone = String(d.phone || '').trim();
  const college = String(d.college || '').trim();
  const team = String(d.team || '').trim();
  const level = String(d.level || '').trim();
  const size = Number(d.size);

  if (!phone || !college || !team || !level || !Number.isInteger(size) || size < 1 || size > 5) {
    return out({ ok: false, error: 'invalid' });
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const user = findUserByEmail(getOrCreateUsersSheet(), payload.email);
    if (!user) return out({ ok: false, error: 'unauthorized' });

    const name = String(d.name || user.name).trim() || user.name;
    const track = String(d.track || '').trim();
    const diet = String(d.diet || '').trim();
    const now = new Date();

    const regSheet = getOrCreateRegSheet();
    const existing = findRegistrationRowIndex(regSheet, user.email);
    const rowValues = [now, name, user.email, phone, college, team, size, level, track, diet];

    if (existing > 1) {
      regSheet.getRange(existing, 1, 1, 10).setValues([rowValues]);
    } else {
      regSheet.appendRow(rowValues);
    }

    return out({
      ok: true,
      updated: existing > 1,
      registration: {
        timestamp: now.toISOString(),
        name: name,
        email: user.email,
        phone: phone,
        college: college,
        team: team,
        size: size,
        level: level,
        track: track,
        diet: diet
      }
    });
  } catch (err) {
    return out({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   Organizer Admin Auth & Data
   ========================================================================== */

function handleAdminLogin(d) {
  const cache = CacheService.getScriptCache();
  const attempts = Number(cache.get('admin_failed_attempts') || 0);
  if (attempts >= MAX_LOGIN_ATTEMPTS) {
    return out({ ok: false, error: 'rate_limited' });
  }

  const props = PropertiesService.getScriptProperties();
  const expectedUser = props.getProperty('ADMIN_USER');
  const expectedPass = props.getProperty('ADMIN_PASSWORD');

  // Fail closed until organizer sets ADMIN_USER and ADMIN_PASSWORD in Script Properties
  if (!expectedUser || !expectedPass) {
    return out({ ok: false, error: 'not_configured' });
  }

  const user = String(d.username || '').trim().toLowerCase();
  const pass = String(d.password || '');

  if (!safeEqual(user, expectedUser.trim().toLowerCase()) || !safeEqual(pass, expectedPass)) {
    cache.put('admin_failed_attempts', String(attempts + 1), LOCKOUT_SECONDS);
    return out({ ok: false, error: 'unauthorized' });
  }

  cache.remove('admin_failed_attempts');
  const signingKey = getOrCreateKey(props, 'ADMIN_SIGNING_KEY');
  const token = createSignedToken({ role: 'admin' }, signingKey, ADMIN_TOKEN_TTL_MS);
  const payload = readRegistrations();

  return out({ ok: true, token: token, rows: payload.rows, stats: payload.stats });
}

function handleAdminData(d) {
  const props = PropertiesService.getScriptProperties();
  const signingKey = props.getProperty('ADMIN_SIGNING_KEY');
  const claims = signingKey ? verifySignedToken(String(d.token || ''), signingKey) : null;
  if (!claims || claims.role !== 'admin') {
    return out({ ok: false, error: 'unauthorized' });
  }

  const payload = readRegistrations();
  return out({ ok: true, rows: payload.rows, stats: payload.stats });
}

function readRegistrations() {
  const regSheet = getOrCreateRegSheet();
  const usersSheet = getOrCreateUsersSheet();
  const values = regSheet.getDataRange().getValues();
  const rows = [];
  let totalParticipants = 0;
  const tracks = {};
  const levels = {};

  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[1] && !r[2]) continue;

    const size = Number(r[6]) || 0;
    const level = String(r[7] || '');
    const track = String(r[8] || 'Unspecified') || 'Unspecified';

    totalParticipants += size;
    if (level) levels[level] = (levels[level] || 0) + 1;
    tracks[track] = (tracks[track] || 0) + 1;

    rows.push({
      timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0] || ''),
      name: String(r[1] || ''),
      email: String(r[2] || ''),
      phone: String(r[3] || ''),
      college: String(r[4] || ''),
      team: String(r[5] || ''),
      size: size,
      level: level,
      track: String(r[8] || ''),
      diet: String(r[9] || '')
    });
  }

  rows.reverse();
  const usersCount = Math.max(usersSheet.getLastRow() - 1, 0);
  return {
    rows: rows,
    stats: {
      teams: rows.length,
      participants: totalParticipants,
      users: usersCount,
      tracks: tracks,
      levels: levels
    }
  };
}

/* ==========================================================================
   Sheet & Crypto Helpers
   ========================================================================== */

function getOrCreateUsersSheet() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(USERS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(USERS_SHEET);
    sheet.appendRow(['Created At', 'Email', 'Full Name', 'Salt', 'Password Hash']);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Created At', 'Email', 'Full Name', 'Salt', 'Password Hash']);
  }
  return sheet;
}

function getOrCreateRegSheet() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(REG_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(REG_SHEET);
    sheet.appendRow([
      'Timestamp', 'Full Name', 'Email', 'Phone', 'College',
      'Team Name', 'Team Size', 'Experience', 'Track', 'Diet'
    ]);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      'Timestamp', 'Full Name', 'Email', 'Phone', 'College',
      'Team Name', 'Team Size', 'Experience', 'Track', 'Diet'
    ]);
  }
  return sheet;
}

function findUserByEmail(usersSheet, email) {
  const lastRow = usersSheet.getLastRow();
  if (lastRow < 2) return null;
  const rows = usersSheet.getRange(2, 1, lastRow - 1, 5).getValues();
  for (let i = 0; i < rows.length; i++) {
    const rowEmail = String(rows[i][1] || '').trim().toLowerCase();
    if (rowEmail === email) {
      return {
        email: rowEmail,
        name: String(rows[i][2] || ''),
        salt: String(rows[i][3] || ''),
        hash: String(rows[i][4] || '')
      };
    }
  }
  return null;
}

function findRegistrationRowIndex(regSheet, email) {
  const lastRow = regSheet.getLastRow();
  if (lastRow < 2) return -1;
  const emails = regSheet.getRange(2, 3, lastRow - 1, 1).getValues().flat();
  for (let i = 0; i < emails.length; i++) {
    if (String(emails[i] || '').trim().toLowerCase() === email) {
      return i + 2;
    }
  }
  return -1;
}

function findRegistrationByEmail(regSheet, email) {
  const idx = findRegistrationRowIndex(regSheet, email);
  if (idx < 2) return null;
  const r = regSheet.getRange(idx, 1, 1, 10).getValues()[0];
  return {
    timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0] || ''),
    name: String(r[1] || ''),
    email: String(r[2] || ''),
    phone: String(r[3] || ''),
    college: String(r[4] || ''),
    team: String(r[5] || ''),
    size: Number(r[6]) || 1,
    level: String(r[7] || ''),
    track: String(r[8] || ''),
    diet: String(r[9] || '')
  };
}

function verifyUserRequest(token) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('USER_SIGNING_KEY');
  if (!key) return null;
  const claims = verifySignedToken(String(token || ''), key);
  if (!claims || claims.role !== 'user' || !claims.email) return null;
  return claims;
}

function getOrCreateKey(props, propertyName) {
  let key = props.getProperty(propertyName);
  if (!key) {
    key = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty(propertyName, key);
  }
  return key;
}

function createSignedToken(claims, signingKey, ttlMs) {
  const body = Object.assign({}, claims, { exp: Date.now() + ttlMs });
  const payloadB64 = Utilities.base64EncodeWebSafe(JSON.stringify(body));
  const sigB64 = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(payloadB64, signingKey)
  );
  return payloadB64 + '.' + sigB64;
}

function verifySignedToken(token, signingKey) {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const expectedSig = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[0], signingKey)
  );
  if (!safeEqual(parts[1], expectedSig)) return null;

  try {
    const json = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    const claims = JSON.parse(json);
    if (!claims || !Number.isFinite(claims.exp) || Date.now() > claims.exp) return null;
    return claims;
  } catch (err) {
    return null;
  }
}

function hashPassword(password, salt) {
  let bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + password);
  for (let i = 1; i < HASH_ROUNDS; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  }
  return Utilities.base64EncodeWebSafe(bytes);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function safeEqual(a, b) {
  const strA = String(a);
  const strB = String(b);
  const maxLen = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < strA.length ? strA.charCodeAt(i) : 0;
    const codeB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
