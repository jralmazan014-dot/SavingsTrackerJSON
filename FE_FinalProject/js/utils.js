const SQL_FMT_LEN = 19;

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function icon(name, cls) {
  return '<svg class="icon ' + esc(cls || '') + '" aria-hidden="true"><use href="#i-' + esc(name) + '"/></svg>';
}

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function stamp(d) { return ymd(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
function nowStamp() { return stamp(new Date()); }
function parseStamp(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
}
function parseDay(s) { const d = parseStamp(s); return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null; }
function today() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes(), d.getSeconds()); }
function addHours(d, n) { return new Date(d.getTime() + n * 3600000); }
function d0(d) { return ymd(d) + ' 00:00:00'; }
function d1(d) { return ymd(d) + ' 23:59:59'; }
function monday(d) { return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7)); }
function daysInMonth(d) { return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fmtDate(v) {
  const d = parseStamp(v);
  return d ? MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : (v || '');
}

/* ---------- money ---------- */
function round2(v) { return Math.round((v + Number.EPSILON) * 100) / 100; }
function parseAmount(raw) {
  const v = round2(parseFloat(raw));
  return Number.isFinite(v) && v > 0 ? v : null;
}
function peso(v) {
  return currencySymbol() + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fm(v, sym) {
  sym = sym === undefined ? currencySymbol() : sym;
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  return sym + Number(v).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/* ---------- input cleaning ---------- */
function clean(v) { return String(v || '').trim().slice(0, 50); }
