/* Runs every five minutes. Sends reminders that are due, by push and, where the traveller asked for it, by e-mail. */

function sendDueReminders() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var now = Date.now(), rows = firestore('post', '/documents:runQuery', { structuredQuery: {
      from: [{ collectionId: 'reminders', allDescendants: true }], limit: 100, orderBy: [{ field: { fieldPath: 'fireAt' } }],
      where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'scheduled' } } },
        { fieldFilter: { field: { fieldPath: 'fireAt' }, op: 'LESS_THAN_OR_EQUAL', value: { integerValue: String(now) } } }
      ] } }
    } }) || [];
    var people = {};
    rows.forEach(function (row) {
      if (!row.document) return;
      var name = row.document.name, m = name.match(/\/documents\/users\/([^\/]+)\/trips\/[^\/]+\/reminders\/[^\/]+$/);
      if (!m) return;
      var r = fsFields(row.document), who = people[m[1]] || (people[m[1]] = person(m[1]));
      // A reminder that is hours late would only confuse, and an account that left the allow list gets nothing.
      var late = now - r.fireAt > 6 * 36e5;
      try { if (!late && who.allowed) deliver(who, r, m[1]); } catch (e) { console.error(e.message); }
      firestore('patch', name.slice(name.indexOf('/documents')) + '?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt&currentDocument.exists=true', { fields: { status: { stringValue: late ? 'cancelled' : 'sent' }, updatedAt: { integerValue: String(now) } } });
    });
  } finally { lock.releaseLock(); }
}

function person(uid) {
  var profile = readDoc('users/' + uid) || {}, s = readDoc('users/' + uid + '/settings/app') || {}, email = String(profile.email || '').toLowerCase();
  var devices = s.notify ? ((firestore('get', '/documents/users/' + uid + '/devices?pageSize=20') || {}).documents || []).map(function (d) { return { name: d.name, token: fsFields(d).token }; }) : [];
  return { email: email, allowed: !!email && isAllowed(email), mail: s.notifyEmail === true, devices: devices };
}

function deliver(who, r, uid) {
  var app = prop('APP_URL').replace(/\/$/, ''), path = /^\/(?!\/)/.test(r.url || '') ? r.url : '/';
  who.devices.forEach(function (d) {
    try {
      googleApi('post', 'https://fcm.googleapis.com/v1/projects/' + prop('FIREBASE_PROJECT_ID') + '/messages:send', { message: {
        token: d.token, data: { title: String(r.title), body: String(r.body || ''), url: path, id: String(r.id) }, webpush: { headers: { Urgency: 'high', TTL: '7200' } }
      } });
    } catch (e) {
      // The browser dropped this subscription, so forget it.
      if (e.status === 404 || /UNREGISTERED/.test(e.body || '')) firestore('delete', d.name.slice(d.name.indexOf('/documents')));
      else console.error('Push failed: ' + e.message);
    }
  });
  if (r.email === true && who.mail && MailApp.getRemainingDailyQuota() > 5) MailApp.sendEmail({ to: who.email, subject: 'VIA: ' + r.title, body: (r.body || '') + (app ? '\n\n' + app + path : ''), name: 'VIA' });
}
