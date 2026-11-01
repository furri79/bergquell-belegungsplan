// Gemeinsamer, nur lesbarer iCalendar-Feed. Keine externen Abhängigkeiten.
const TYPES = { own: 'Eigenbelegung', beltour: 'Beltour', airbnb: 'Airbnb', other: 'Andere Vermietung' };
const encoder = new TextEncoder();
export function escapeIcs(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}
export function foldLine(line) {
  let out = '', bytes = 0;
  for (const char of line) {
    const n = encoder.encode(char).length;
    if (bytes + n > 75) { out += '\r\n '; bytes = 1; }
    out += char; bytes += n;
  }
  return out;
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}
function stamp(value) {
  const d = new Date(value || '1970-01-01T00:00:00Z');
  return (isNaN(d.valueOf()) ? new Date(0) : d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
export async function calendarIcs(rows, userId) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Bergquell//Belegungsplan//DE','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Bergquell BQA1MITTE','X-WR-TIMEZONE:Europe/Zurich'];
  const sorted = [...rows].sort((a,b) => String(a.start_date).localeCompare(String(b.start_date)) || String(a.id).localeCompare(String(b.id)));
  for (const row of sorted) {
    if (!Object.hasOwn(TYPES, row.type) || !validDate(row.start_date) || !validDate(row.end_date) || row.end_date <= row.start_date || !row.id) throw Error('Invalid booking');
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(userId + ':' + row.id));
    const uid = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('') + '@bergquell';
    const modified = stamp(row.updated_at);
    lines.push('BEGIN:VEVENT','UID:' + uid,'DTSTAMP:' + modified,'LAST-MODIFIED:' + modified,
      'DTSTART;VALUE=DATE:' + row.start_date.replace(/-/g,''),
      // Abreise ist auch in iCalendar exklusiv: keine zusätzliche gesperrte Nacht.
      'DTEND;VALUE=DATE:' + row.end_date.replace(/-/g,''),
      'SUMMARY:' + escapeIcs(row.type === 'own' ? 'Eigenbelegung' : TYPES[row.type] + ' · Belegt'),
      'LOCATION:Bergquell BQA1MITTE','CATEGORIES:' + escapeIcs(TYPES[row.type]),
      'DESCRIPTION:Anreise belegt. Abreise frei.',
      'STATUS:' + (/unbestätigt|unbestaetigt/i.test(row.booking_status || '') ? 'TENTATIVE' : 'CONFIRMED'),
      'TRANSP:OPAQUE','END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
const commonHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
};
export function createHandler({ url, key, fetchImpl = fetch }) {
  return async function handle(request) {
    const response = (body, status, headers = {}) => new Response(request.method === 'HEAD' ? null : body, { status, headers: { ...commonHeaders, ...headers } });
    if (request.method === 'OPTIONS') return response(null, 204);
    if (!['GET','HEAD'].includes(request.method)) return response('Method not allowed', 405, { Allow: 'GET, HEAD, OPTIONS' });
    const tokens = new URL(request.url).searchParams.getAll('token');
    if (tokens.length !== 1 || !/^[a-f0-9]{64}$/.test(tokens[0])) return response('Kalender nicht gefunden.', 404);
    if (!url || !key) return response('Kalender noch nicht eingerichtet.', 503);
    const headers = { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' };
    async function read(path) {
      const r = await fetchImpl(url.replace(/\/$/,'') + '/rest/v1/' + path, { headers, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw Error('Calendar database unavailable');
      const data = await r.json();
      if (!Array.isArray(data)) throw Error('Invalid database response');
      return data;
    }
    try {
      const owners = await read('bergquell_calendar_tokens?select=user_id&token=eq.' + tokens[0] + '&limit=1');
      if (owners.length !== 1) return response('Kalender nicht gefunden.', 404);
      const userId = owners[0].user_id;
      if (!/^[a-f0-9-]{36}$/i.test(userId || '')) throw Error('Invalid owner');
      const rows = [];
      // Pagination verhindert einen still auf 1000 Buchungen gekürzten Kalender.
      for (let offset = 0; ; offset += 1000) {
        if (offset >= 50000) throw Error('Calendar too large');
        const batch = await read('bergquell_bookings?select=id,type,start_date,end_date,booking_status,updated_at&user_id=eq.' + userId + '&order=start_date.asc,id.asc&offset=' + offset + '&limit=1000');
        rows.push(...batch);
        if (batch.length < 1000) break;
      }
      // Link könnte während eines längeren Abrufs widerrufen worden sein.
      const stillValid = await read('bergquell_calendar_tokens?select=user_id&token=eq.' + tokens[0] + '&limit=1');
      if (stillValid.length !== 1 || stillValid[0].user_id !== userId) return response('Kalender nicht gefunden.', 404);
      const ics = await calendarIcs(rows, userId);
      return response(ics, 200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="Bergquell.ics"' });
    } catch {
      // Keine URLs, Tokens, Datenbankdetails oder Service-Schlüssel protokollieren.
      return response('Kalender vorübergehend nicht verfügbar. Bitte später erneut versuchen.', 503, { 'Retry-After': '300' });
    }
  };
}
if (typeof Deno !== 'undefined') {
  Deno.serve(createHandler({ url: Deno.env.get('SUPABASE_URL'), key: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') }));
}
