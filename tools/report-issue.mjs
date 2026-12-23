// بيفتح أو يحدّث Issue واحدة اسمها "إذاعات مش شغالة" بنتيجة الفحص. ومش بيعدّل stations.json أبداً.
import fs from 'fs';
const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const TITLE = 'إذاعات مش شغالة (فحص يومي)';
const report = JSON.parse(fs.readFileSync(process.env.REPORT_FILE || 'check-report.json', 'utf8'));
const api = async (path, opts = {}) => {
  const res = await fetch(`${API}/repos/${GITHUB_REPOSITORY}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
};
const open = (await api(`/issues?state=open&per_page=100`)).find((i) => i.title === TITLE);
const ids = report.dead.map((d) => d.id).sort().join(',');
const marker = `<!-- dead:${ids} -->`;
if (!report.dead.length) {
  if (open) {
    await api(`/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body: `كل الإذاعات (${report.total}) شغالة في فحص ${report.checkedAt}. بقفل الـ Issue دي.` }) });
    await api(`/issues/${open.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
  }
  console.log('كله شغال.');
  process.exit(0);
}
const rows = report.dead.map((d) => `| \`${d.id}\` | ${d.name} | ${d.why} |`).join('\n');
const body = `${marker}\nفحص ${report.checkedAt}: **${report.dead.length} من ${report.total}** إذاعة مش شغالة (اتجربت مرتين بينهم دقيقة).\n\n| id | الإذاعة | السبب |\n|---|---|---|\n${rows}\n\n**الفحص مش بيشيل أي إذاعة.** لو عاوز تشيل واحدة، امسح سطرها من \`stations.json\`. ولو وقفت يوم واحد بس، غالباً هترجع لوحدها.\n\nملحوظة: الفحص بيشتغل من سيرفرات GitHub في أمريكا، فإذاعة بتمنع البث برا بلدها ممكن تظهر هنا وهي شغالة عندك.`;
if (!open) {
  await api(`/issues`, { method: 'POST', body: JSON.stringify({ title: TITLE, body }) });
  console.log('فتحت Issue جديدة.');
} else if (!open.body || !open.body.includes(marker)) {
  await api(`/issues/${open.number}`, { method: 'PATCH', body: JSON.stringify({ body }) });
  await api(`/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body: `القايمة اتغيرت في فحص ${report.checkedAt}: الواقف دلوقتي ${report.dead.length}. التفاصيل فوق.` }) });
  console.log('حدّثت الـ Issue.');
} else console.log('نفس الإذاعات الواقفة من امبارح، مفيش جديد.');
