// بيتأكد إن قايمة الإذاعات سليمة قبل ما الإكستنشن يستخدمها.
// لو فيه أي غلطة، القايمة كلها بتترفض والإكستنشن بيكمل بآخر قايمة سليمة.
// (نفس الملف ده بيستخدمه فحص GitHub عشان يمنع حفظ قايمة بايظة)
export const TYPES = ['country', 'reciter', 'general'];

export function validateCatalog(data) {
  const errors = [];
  const err = (m) => { if (errors.length < 30) errors.push(m); };
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: ['الملف لازم يبقى object واحد'] };
  if (data.version !== 1) err('version لازم يبقى 1');
  const countries = data.countries;
  if (!countries || typeof countries !== 'object' || Array.isArray(countries)) err('countries ناقصة');
  else for (const [k, v] of Object.entries(countries)) {
    if (!/^[A-Z]{2}$/.test(k)) err(`كود دولة غلط: ${k}`);
    if (typeof v !== 'string' || !v.trim() || v.length > 40) err(`اسم الدولة ${k} غلط`);
  }
  if (!Array.isArray(data.countryOrder) || data.countryOrder.some((c) => typeof c !== 'string')) err('countryOrder لازم تبقى قايمة أكواد');
  const st = data.stations;
  if (!Array.isArray(st) || st.length < 1 || st.length > 500) {
    err('stations لازم تبقى قايمة فيها من 1 لـ 500 إذاعة');
  } else {
    const ids = new Set();
    st.forEach((s, i) => {
      const at = `الإذاعة رقم ${i + 1}${s && s.id ? ` (${s.id})` : ''}`;
      if (!s || typeof s !== 'object') { err(`${at}: مش object`); return; }
      if (typeof s.id !== 'string' || !/^[a-z0-9_]{2,60}$/.test(s.id)) err(`${at}: id لازم حروف إنجليزي صغيرة وأرقام و _ بس`);
      else if (ids.has(s.id)) err(`${at}: الـ id ده متكرر`);
      else ids.add(s.id);
      if (!TYPES.includes(s.type)) err(`${at}: type لازم يبقى country أو reciter أو general`);
      if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 80) err(`${at}: الاسم ناقص أو طويل أوي`);
      if (s.note != null && (typeof s.note !== 'string' || s.note.length > 60)) err(`${at}: note طويلة أوي`);
      if (s.type === 'country' && (typeof s.country !== 'string' || !countries || !countries[s.country])) err(`${at}: country لازم يبقى كود دولة موجود في countries`);
      if (s.hls != null && typeof s.hls !== 'boolean') err(`${at}: hls لازم true أو false`);
      let u = null;
      try { u = new URL(s.url); } catch (e) { /* */ }
      if (!u || u.protocol !== 'https:' || s.url.length > 500) err(`${at}: الرابط لازم يبدأ بـ https://`);
    });
  }
  return { ok: errors.length === 0, errors };
}
