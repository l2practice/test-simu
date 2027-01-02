/*
 * VIA backend (Google Apps Script)
 *
 * The web app is reachable by anyone with the URL, so every request except the health check
 * must carry a Firebase ID token. The token is verified with Google on each call, the e-mail must be on
 * the allow list, and the user id always comes from the verified token, never from the request body.
 *
 * Script Properties (Project Settings > Script Properties):
 *   FIREBASE_PROJECT_ID   required
 *   FIREBASE_API_KEY      required, the web API key of the same project
 *   GEMINI_API_KEY        optional, turns on the assistant, guides and reading scans
 *   GEMINI_MODEL          optional, default gemini-flash-latest
 *   OPENWEATHER_API_KEY   optional, adds official weather warnings
 *   ALLOWED_EMAILS        optional, comma separated. Default: only the owner of this script
 *   APP_URL               optional, used for links in e-mails and notifications
 *
 * After deploying, run setup() once from the editor to grant access and start the reminder trigger.
 */

function prop(name) { return PropertiesService.getScriptProperties().getProperty(name) || ''; }
function ownerEmail() { return Session.getEffectiveUser().getEmail().toLowerCase(); }

function Fail(code, message) { var e = new Error(message); e.viaCode = code; return e; }
function respond(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() { return respond({ ok: true, data: { service: 'via' } }); }

/** action: [handler, owner only, calls allowed per hour] */
function routes() {
  return {
    'ping': [ping, false, 120],
    'calendar.list': [calendarList, true, 120],
    'calendar.events': [calendarEvents, true, 120],
    'calendar.push': [calendarPush, true, 240],
    'sheets.read': [sheetsRead, true, 60],
    'sheets.template': [sheetsTemplate, true, 10],
    'sheets.export': [sheetsExport, true, 30],
    'drive.upload': [driveUpload, false, 120],
    'drive.get': [driveGet, false, 300],
    'drive.remove': [driveRemove, false, 200],
    'drive.rename': [driveRename, false, 120],
    'drive.search': [driveSearch, true, 120],
    'drive.import': [driveImport, true, 60],
    'ai.chat': [aiChat, false, 40],
    'ai.extract': [aiExtract, false, 60],
    'ai.guide': [aiGuide, false, 30],
    'weather.get': [weatherGet, false, 120],
    'account.wipe': [accountWipe, false, 5]
  };
}

function doPost(e) {
  try {
    var p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var all = routes(), route = Object.prototype.hasOwnProperty.call(all, p.action) ? all[p.action] : null;
    if (!route) throw Fail('bad_request', 'Unknown action');
    var user = verifyUser(p.idToken);
    if (route[1] && !user.owner) throw Fail('owner_only', 'Only the owner of this backend can use their Google Calendar, Sheets and Drive search.');
    rateLimit(user.uid, p.action, route[2]);
    var data = route[0](p, user);
    return respond({ ok: true, data: data === undefined ? null : data });
  } catch (err) {
    // Unexpected errors are logged for the owner and described only in general terms to the caller.
    if (!err.viaCode) console.error(err.stack || err);
    return respond({ ok: false, code: err.viaCode || 'backend', error: err.viaCode ? err.message : 'The backend had a problem. Check the Apps Script log.' });
  }
}

function sha(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }

/** Asks Firebase who the token belongs to. Expired, forged and other projects' tokens are refused there. */
function verifyUser(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 5000) throw Fail('auth', 'Sign in again.');
  if (!prop('FIREBASE_API_KEY')) throw Fail('unconfigured', 'FIREBASE_API_KEY is not set in Script Properties.');
  var cache = CacheService.getScriptCache(), key = 'tok_' + sha(idToken), hit = cache.get(key), u;
  if (hit) u = JSON.parse(hit);
  else {
    var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(prop('FIREBASE_API_KEY')), {
      method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true
    });
    var found = r.getResponseCode() === 200 ? (JSON.parse(r.getContentText()).users || [])[0] : null;
    if (!found || !found.emailVerified || found.disabled) throw Fail('auth', 'Sign in again.');
    u = { uid: found.localId, email: String(found.email).toLowerCase() };
    cache.put(key, JSON.stringify(u), 300);
  }
  if (!isAllowed(u.email)) throw Fail('not_allowed', 'This account is not on the allow list of this backend.');
  u.owner = u.email === ownerEmail();
  return u;
}

function isAllowed(email) {
  var list = prop('ALLOWED_EMAILS').toLowerCase().split(',').map(function (x) { return x.trim(); }).filter(String);
  return email === ownerEmail() || list.indexOf(email) >= 0;
}

function rateLimit(uid, action, perHour) {
  var cache = CacheService.getScriptCache(), key = 'rl_' + uid + '_' + action + '_' + Math.floor(Date.now() / 36e5), n = Number(cache.get(key) || 0);
  if (n >= perHour) throw Fail('rate', 'Too many requests. Try again later.');
  cache.put(key, String(n + 1), 3700);
}

function ping(p, user) {
  return { email: user.email, owner: user.owner, features: { calendar: user.owner, sheets: user.owner, drive: true, gemini: !!prop('GEMINI_API_KEY'), openweather: !!prop('OPENWEATHER_API_KEY'), reminders: ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendDueReminders'; }) } };
}

/** Run once from the editor. */
function setup() {
  if (!prop('FIREBASE_PROJECT_ID') || !prop('FIREBASE_API_KEY')) throw new Error('Set FIREBASE_PROJECT_ID and FIREBASE_API_KEY in Script Properties first.');
  rootFolder();
  Calendar.CalendarList.list({ maxResults: 1 });
  firestore('get', '/documents/users?pageSize=1');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendDueReminders') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendDueReminders').timeBased().everyMinutes(5).create();
  console.log('VIA is ready. Owner: ' + ownerEmail() + '. E-mails left today: ' + MailApp.getRemainingDailyQuota());
}

/* ---------- Firestore, as the owner of the Firebase project ---------- */
function googleApi(method, url, body) {
  var o = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': prop('FIREBASE_PROJECT_ID') } };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(url, o), code = r.getResponseCode(), text = r.getContentText();
  if (code >= 300) { var e = new Error(url.split('?')[0] + ' answered ' + code + ': ' + text.slice(0, 400)); e.status = code; e.body = text; throw e; }
  return text ? JSON.parse(text) : null;
}
function firestore(method, path, body) { return googleApi(method, 'https://firestore.googleapis.com/v1/projects/' + prop('FIREBASE_PROJECT_ID') + '/databases/(default)' + path, body); }
function fsValue(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  return null;
}
function fsFields(doc) { var o = {}, f = (doc && doc.fields) || {}; Object.keys(f).forEach(function (k) { o[k] = fsValue(f[k]); }); return o; }
function readDoc(path) { try { return fsFields(firestore('get', '/documents/' + path)); } catch (e) { if (e.status === 404) return null; throw e; } }

/** The user's own privacy choices, read from their settings rather than trusted from the request. */
function requireAiConsent(user, sensitive) {
  var s = readDoc('users/' + user.uid + '/settings/app') || {};
  if (s.aiConsent !== true) throw Fail('consent', 'Gemini is turned off in Settings.');
  if (sensitive && s.aiSensitiveConsent !== true) throw Fail('consent', 'Passports and visas are not sent to Gemini unless you allow it in Settings.');
}

function accountWipe(p, user) {
  if (p.confirm !== 'DELETE') throw Fail('bad_request', 'Not confirmed');
  var token;
  do {
    var r = Drive.Files.list({ q: "appProperties has { key='viaUid' and value='" + user.uid + "' }", fields: 'nextPageToken, files(id)', pageSize: 200, pageToken: token });
    (r.files || []).forEach(function (f) { Drive.Files.remove(f.id); });
    token = r.nextPageToken;
  } while (token);
}
