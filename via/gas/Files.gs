/*
 * Documents live in a private "VIA Documents" folder in the owner's Drive. Files are never shared or made public:
 * the app receives their bytes only through this script, after the ID token is checked, and only for the user the file belongs to.
 */
var MAX_BYTES = 15 * 1024 * 1024;
var TYPES = { 'application/pdf': [0x25, 0x50, 0x44, 0x46], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] };

function rootFolder() {
  var id = prop('VIA_FOLDER_ID');
  if (id) { try { var f = Drive.Files.get(id, { fields: 'id,trashed' }); if (!f.trashed) return f.id; } catch (e) { /* recreated below */ } }
  return withLock(function () {
    var again = prop('VIA_FOLDER_ID');
    if (again && again !== id) return again;
    var made = Drive.Files.create({ name: 'VIA Documents', mimeType: 'application/vnd.google-apps.folder' }, null, { fields: 'id' });
    PropertiesService.getScriptProperties().setProperty('VIA_FOLDER_ID', made.id);
    return made.id;
  });
}
function withLock(f) { var l = LockService.getScriptLock(); l.waitLock(20000); try { return f(); } finally { l.releaseLock(); } }

function cleanName(s) { return String(s || 'document').replace(/[\\\/\u0000-\u001f]/g, ' ').trim().slice(0, 180) || 'document'; }
function ident(s) { if (!/^[\w-]{1,80}$/.test(String(s))) throw Fail('bad_request', 'Bad id'); return String(s); }

function decode(base64) {
  if (typeof base64 !== 'string' || base64.length > MAX_BYTES * 1.4) throw Fail('size', 'The file is larger than 15 MB.');
  var bytes = Utilities.base64Decode(base64);
  if (!bytes.length || bytes.length > MAX_BYTES) throw Fail('size', 'The file is empty or larger than 15 MB.');
  return bytes;
}
/** The type is read from the file's first bytes, not from what the request claims. */
function sniff(bytes) { return Object.keys(TYPES).filter(function (m) { return TYPES[m].every(function (b, i) { return (bytes[i] & 0xff) === b; }); })[0] || null; }

/** Returns the file only when it belongs to this user. */
function ownFile(fileId, user) {
  var f;
  try { f = Drive.Files.get(ident(fileId), { fields: 'id,name,mimeType,size,trashed,appProperties' }); } catch (e) { throw Fail('missing', 'This file is no longer in Drive.'); }
  if (f.trashed || !f.appProperties || f.appProperties.viaUid !== user.uid) throw Fail('missing', 'This file is no longer in Drive.');
  return f;
}

function driveUpload(p, user) {
  var bytes = decode(p.base64), type = sniff(bytes);
  if (!type) throw Fail('type', 'Only PDF, JPG and PNG files are accepted.');
  var docId = ident(p.docId), tripId = ident(p.tripId);
  // A retry after a lost answer finds the first upload instead of storing the file twice.
  var old = (Drive.Files.list({ q: "trashed=false and appProperties has { key='viaDoc' and value='" + docId + "' } and appProperties has { key='viaUid' and value='" + user.uid + "' }", fields: 'files(id)' }).files || [])[0];
  if (old) return { fileId: old.id };
  var f = Drive.Files.create({ name: cleanName(p.name), parents: [rootFolder()], appProperties: { viaUid: user.uid, viaDoc: docId, viaTrip: tripId } }, Utilities.newBlob(bytes, type, cleanName(p.name)), { fields: 'id' });
  return { fileId: f.id };
}

function bytesOf(id) { return DriveApp.getFileById(id).getBlob(); }
function driveGet(p, user) { var f = ownFile(p.fileId, user); return { mimeType: f.mimeType, base64: Utilities.base64Encode(bytesOf(f.id).getBytes()) }; }
/** Moves the file to Drive's trash, where the owner can still restore it for 30 days. */
function driveRemove(p, user) { try { Drive.Files.update({ trashed: true }, ownFile(p.fileId, user).id); } catch (e) { if (e.viaCode !== 'missing') throw e; } }
function driveRename(p, user) { Drive.Files.update({ name: cleanName(p.name) }, ownFile(p.fileId, user).id); }

function driveSearch(p) {
  var q = String(p.q || '').slice(0, 100).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  var r = Drive.Files.list({
    q: "trashed=false and (mimeType='application/pdf' or mimeType='image/jpeg' or mimeType='image/png')" + (q ? " and name contains '" + q + "'" : ''),
    orderBy: 'modifiedTime desc', pageSize: 25, fields: 'files(id,name,mimeType,size,modifiedTime)'
  });
  return (r.files || []).map(function (f) { return { id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0), modified: Date.parse(f.modifiedTime) }; });
}

/** Keeps a private copy, so later changes to the original do not break the ticket. */
function driveImport(p, user) {
  var src = Drive.Files.get(ident(p.fileId), { fields: 'id,name,mimeType,size' });
  if (!TYPES[src.mimeType]) throw Fail('type', 'Only PDF, JPG and PNG files are accepted.');
  if (Number(src.size) > MAX_BYTES) throw Fail('size', 'The file is larger than 15 MB.');
  var f = Drive.Files.copy({ name: src.name, parents: [rootFolder()], appProperties: { viaUid: user.uid, viaDoc: ident(p.docId), viaTrip: ident(p.tripId) } }, src.id, { fields: 'id' });
  return { fileId: f.id, name: src.name, mimeType: src.mimeType, size: Number(src.size), base64: Utilities.base64Encode(bytesOf(f.id).getBytes()) };
}

/* ---------- Sheets ---------- */
function sheetsRead(p) {
  var ss;
  try { ss = SpreadsheetApp.openById(ident(p.id)); } catch (e) { throw Fail('missing', 'VIA cannot open this sheet. Check the link and that your account can view it.'); }
  var tz = ss.getSpreadsheetTimeZone();
  return {
    id: ss.getId(), title: ss.getName(), modified: DriveApp.getFileById(ss.getId()).getLastUpdated().getTime(),
    sheets: ss.getSheets().filter(function (s) { return !s.isSheetHidden() && s.getLastRow() > 0; }).slice(0, 20).map(function (s) {
      var range = s.getRange(1, 1, Math.min(s.getLastRow(), 1000), Math.min(s.getLastColumn(), 40)), shown = range.getDisplayValues();
      var v = range.getValues().map(function (row, i) { return row.map(function (c, k) { return plain(c, tz, shown[i][k]); }); });
      return { name: s.getName(), headers: v[0].map(String), rows: v.slice(1) };
    })
  };
}
/**
 * Dates leave here as text, so no time zone is applied twice. A time-only cell arrives as a date in December 1899, when many
 * zones had odd offsets such as +7:06, so the text shown in the cell is used instead.
 */
function plain(c, tz, shown) {
  if (Object.prototype.toString.call(c) !== '[object Date]') return c;
  return c.getFullYear() < 1901 ? shown : Utilities.formatDate(c, tz, 'yyyy-MM-dd');
}

var TEMPLATE = {
  "Trip": ["Title", "Start date", "End date", "Time zone", "Currency", "Budget", "Cities", "Travellers"],
  "Itinerary": ["ID", "Date", "Start time", "End time", "Title", "Type", "City", "Place", "Address", "Latitude", "Longitude", "Duration (min)", "Transport", "Travel time (min)", "Booking reference", "Cost", "Currency", "Notes", "Outdoor"],
  "Bookings": ["ID", "Title", "Type", "Reference", "Date", "Time", "Provider", "Status", "Notes"],
  "Preparation": ["ID", "Task", "Description", "Category", "Deadline", "Priority", "Minutes needed", "Done"],
  "Packing": ["ID", "Item", "Quantity", "Category", "Bag", "Traveller", "Notes", "Packed"],
  "Documents": ["ID", "Name", "Category", "Drive link", "Expires"],
  "Expenses": ["ID", "Title", "Amount", "Currency", "Category", "Date", "Location", "Payment method", "Estimated"],
  "Return": ["ID", "Task", "Due", "Notes", "Done"]
};
function sheetsTemplate() {
  var ss = SpreadsheetApp.create('VIA trip plan'), first = ss.getSheets()[0];
  Object.keys(TEMPLATE).forEach(function (name) {
    var s = ss.insertSheet(name, ss.getNumSheets()), h = TEMPLATE[name];
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#293D50');
    s.setFrozenRows(1);
    h.forEach(function (x, i) { if (/time$/i.test(x)) s.getRange(2, i + 1, 500).setNumberFormat('hh:mm'); else if (/date|^date$|deadline|due|expires/i.test(x)) s.getRange(2, i + 1, 500).setNumberFormat('yyyy-mm-dd'); });
    s.autoResizeColumns(1, h.length);
  });
  ss.deleteSheet(first);
  return { url: ss.getUrl() };
}

function sheetsExport(p) {
  var rows = p.rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000 || !Array.isArray(rows[0])) throw Fail('bad_request', 'Nothing to export.');
  var w = Math.min(rows[0].length, 30);
  var safe = rows.map(function (r) { var o = []; for (var i = 0; i < w; i++) { var c = r[i]; o.push(c === null || c === undefined ? '' : typeof c === 'string' && /^[=+\-@]/.test(c) ? "'" + c : c); } return o; });
  var ss = SpreadsheetApp.create(cleanName(p.title)), s = ss.getSheets()[0];
  s.setName('Expenses').getRange(1, 1, safe.length, w).setValues(safe);
  s.getRange(1, 1, 1, w).setFontWeight('bold').setFontColor('#ffffff').setBackground('#762C3E');
  s.setFrozenRows(1); s.autoResizeColumns(1, w);
  return { url: ss.getUrl() };
}
