/* Google Calendar of the script owner. Nothing read here is stored: it goes straight back to the signed-in owner. */

function calendarList() {
  var out = [], token;
  do {
    var r = Calendar.CalendarList.list({ maxResults: 250, pageToken: token });
    (r.items || []).forEach(function (c) { out.push({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, writable: c.accessRole === 'owner' || c.accessRole === 'writer' }); });
    token = r.nextPageToken;
  } while (token);
  return out;
}

function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }

function calendarEvents(p) {
  if (!Array.isArray(p.ids) || !isDay(p.from) || !isDay(p.to)) throw Fail('bad_request', 'Calendar ids and dates are needed.');
  var span = (Date.parse(p.to) - Date.parse(p.from)) / 864e5;
  if (span < 0 || span > 400) throw Fail('bad_request', 'The date range is too long.');
  var out = [];
  p.ids.slice(0, 40).forEach(function (id) {
    var token, pages = 0;
    try {
      do {
        var r = Calendar.Events.list(String(id), {
          timeMin: p.from + 'T00:00:00Z', timeMax: p.to + 'T23:59:59Z', singleEvents: true, orderBy: 'startTime', maxResults: 1000, pageToken: token,
          fields: 'nextPageToken,timeZone,items(id,status,summary,start,end,location,description,transparency,eventType,extendedProperties/private)'
        });
        (r.items || []).forEach(function (e) { var x = toVia(e, String(id), r.timeZone); if (x) out.push(x); });
        token = r.nextPageToken;
      } while (token && ++pages < 5);
    } catch (err) { console.warn('Calendar skipped: ' + err.message); }
  });
  return out.sort(function (a, b) { return a.start - b.start; });
}

function toVia(e, calendarId, tz) {
  if (e.status === 'cancelled' || !e.start || !e.end || e.eventType === 'workingLocation' || e.eventType === 'birthday') return null;
  var allDay = !!e.start.date, mine = (e.extendedProperties && e.extendedProperties.private) || {};
  var midnight = function (d) { return Utilities.parseDate(d + ' 00:00', tz || 'UTC', 'yyyy-MM-dd HH:mm').getTime(); };
  return {
    id: e.id, calendarId: calendarId, title: e.summary || '', allDay: allDay,
    start: allDay ? midnight(e.start.date) : Date.parse(e.start.dateTime), end: allDay ? midnight(e.end.date) : Date.parse(e.end.dateTime),
    startDate: allDay ? e.start.date : null,
    // Google's end date is the morning after. VIA uses the last day itself.
    endDate: allDay ? new Date(Date.parse(e.end.date) - 864e5).toISOString().slice(0, 10) : null,
    location: e.location || null, description: e.description ? String(e.description).slice(0, 500) : null,
    transparent: e.transparency === 'transparent', fromGmail: e.eventType === 'fromGmail',
    viaId: mine.viaId || null, viaTrip: mine.viaTrip || null
  };
}

/** Creates or updates by VIA's own id, so repeating a push never makes a copy. Only events VIA created are ever changed or deleted. */
function calendarPush(p) {
  var cal = String(p.calendarId || 'primary'), events = (p.events || []).slice(0, 300), lock = LockService.getUserLock();
  if (!lock.tryLock(25000)) throw Fail('busy', 'Another sync is running.');
  try {
    var done = events.map(function (v) {
      var body = {
        summary: String(v.title).slice(0, 500), location: v.location || '', description: v.description || '',
        start: when(v.start, v), end: when(v.end, v),
        reminders: v.reminderMin === null || v.reminderMin === undefined ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: 'popup', minutes: Math.max(0, Math.min(40320, Number(v.reminderMin))) }] },
        extendedProperties: { private: { viaId: String(v.viaId) } }
      };
      if (v.viaTrip) body.extendedProperties.private.viaTrip = String(v.viaTrip);
      var id = ownEvent(cal, v.eventId, v.viaId), e = id ? Calendar.Events.patch(body, cal, id) : Calendar.Events.insert(body, cal);
      return { viaId: v.viaId, eventId: e.id, hash: v.hash };
    });
    (p.remove || []).slice(0, 300).forEach(function (id) { var e = getEvent(cal, String(id)); if (e && isOwn(e)) Calendar.Events.remove(cal, e.id); });
    return done;
  } finally { lock.releaseLock(); }
}

/** The unused half is cleared, or a patch from a timed event to an all-day one would leave both set. */
function when(x, v) { return v.allDay ? { date: x, dateTime: null, timeZone: null } : { date: null, dateTime: x, timeZone: v.timeZone }; }
function getEvent(cal, id) { try { var e = Calendar.Events.get(cal, id); return e.status === 'cancelled' ? null : e; } catch (err) { return null; } }
function isOwn(e) { return !!(e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.viaId); }
function ownEvent(cal, eventId, viaId) {
  var e = eventId ? getEvent(cal, String(eventId)) : null;
  if (e && isOwn(e)) return e.id;
  var found = (Calendar.Events.list(cal, { privateExtendedProperty: 'viaId=' + viaId, maxResults: 1, showDeleted: false }).items || [])[0];
  return found ? found.id : null;
}
