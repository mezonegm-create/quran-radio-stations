// فحص يومي: بيجرب كل رابط إذاعة ويشوف هل البث شغال.
// مش بيشيل أي إذاعة من القايمة. لو فيه إذاعات واقفة بيفتح Issue واحدة على GitHub فيها أسماءها.
import fs from 'fs';

const FILE = process.env.STATIONS_FILE || 'stations.json';
const MIN_BYTES = 16 * 1024;     // لازم ييجي على الأقل 16 كيلوبايت صوت
const TIMEOUT = 15000;
const ALLOW_HTTP = process.env.ALLOW_HTTP === '1'; // للتجربة المحلية بس

async function readSome(res, limit, ms) {
  const reader = res.body.getReader();
  let n = 0;
  const end = Date.now() + ms;
  try {
    while (n < limit && Date.now() < end) {
      const r = await Promise.race([reader.read(), new Promise((ok) => setTimeout(() => ok({ timeout: true }), Math.max(1, end - Date.now())))]);
      if (r.timeout || r.done) break;
      n += r.value.length;
    }
  } finally { reader.cancel().catch(() => {}); }
  return n;
}

async function get(url, ctrl) {
  return fetch(url, { signal: ctrl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (station-check)', 'Icy-MetaData': '0' } });
}

async function checkHls(url, ctrl) {
  let res = await get(url, ctrl);
  if (!res.ok) return `HTTP ${res.status}`;
  let text = await res.text();
  let base = res.url;
  const variant = text.split('\n').map((l) => l.trim()).find((l, i, a) => l && !l.startsWith('#') && a[i - 1] && a[i - 1].startsWith('#EXT-X-STREAM-INF'));
  if (variant) {
    res = await get(new URL(variant, base).href, ctrl);
    if (!res.ok) return `قايمة التشغيل HTTP ${res.status}`;
    text = await res.text(); base = res.url;
  }
  const segs = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (!segs.length) return 'قايمة التشغيل فاضية';
  res = await get(new URL(segs[segs.length - 1], base).href, ctrl);
  if (!res.ok) return `جزء الصوت HTTP ${res.status}`;
  const n = await readSome(res, 8 * 1024, 10000);
  return n >= 4 * 1024 ? null : `جزء الصوت صغير (${n} بايت)`;
}

async function checkOne(st) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT + 12000);
  try {
    if (!ALLOW_HTTP && !st.url.startsWith('https://')) return 'الرابط مش https';
    if (st.hls || /\.m3u8(\?|$)/i.test(st.url)) return await checkHls(st.url, ctrl);
    const res = await get(st.url, ctrl);
    if (!res.ok) return `HTTP ${res.status}`;
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (type.includes('text/html')) return 'الرابط بيفتح صفحة ويب مش بث صوت';
    const n = await readSome(res, MIN_BYTES, 10000);
    return n >= MIN_BYTES ? null : `البث بطيء أو واقف (وصل ${Math.round(n / 1024)} كيلوبايت في 10 ثواني)`;
  } catch (e) {
    return e.name === 'AbortError' ? 'مفيش رد خلال 27 ثانية' : `خطأ اتصال (${e.cause?.code || e.message})`;
  } finally { clearTimeout(t); }
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let results = await pool(data.stations, 6, checkOne);
// اللي فشل نجربه تاني بعد دقيقة، عشان مانبلغش عن وقفة لحظية
const failed = data.stations.filter((_, i) => results[i]);
if (failed.length && !process.env.NO_RETRY) {
  await new Promise((r) => setTimeout(r, 60000));
  const again = await pool(failed, 6, checkOne);
  failed.forEach((st, j) => { if (!again[j]) results[data.stations.indexOf(st)] = null; });
}
const dead = data.stations.map((s, i) => ({ ...s, why: results[i] })).filter((s) => s.why);
const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
console.log(`اتفحص ${data.stations.length} إذاعة، الواقف: ${dead.length}`);
for (const d of dead) console.log(`- ${d.id}: ${d.why}`);

const report = {
  checkedAt: now, total: data.stations.length, dead: dead.map(({ id, name, url, why }) => ({ id, name, url, why })),
};
fs.writeFileSync(process.env.REPORT_FILE || 'check-report.json', JSON.stringify(report, null, 2));
