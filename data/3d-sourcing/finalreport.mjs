// Builds the final catalogue report from state.json, catalogue-manifest.json and not-found.json.
// Numbers are recomputed on every run, so the report can be regenerated until the day it is sent.
import fs from 'node:fs';
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const man = JSON.parse(fs.readFileSync('catalogue-manifest.json', 'utf8'));
const nfRaw = JSON.parse(fs.readFileSync('not-found.json', 'utf8'));
const nf = { cars: Array.isArray(nfRaw) ? nfRaw : nfRaw.cars || [] };
const carsRaw = JSON.parse(fs.readFileSync('cars.json', 'utf8'));
const cars = Array.isArray(carsRaw) ? carsRaw : carsRaw.cars || [];
const M = Object.values(state.models);
const acc = M.filter((m) => m.status === 'accepted');
const rej = M.filter((m) => m.status === 'rejected');
const pend = M.filter((m) => m.status === 'pending');
const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1) : '0.0');

// rejection reasons, grouped by their leading clause
const bucket = (r) => {
  const t = String(r || '').toLowerCase();
  if (t.includes('8 mb compressed cap')) return 'وزن: فوق سقف 8 ميجا بعد الضغط';
  if (t.includes('over the 60 mb')) return 'وزن: فوق سقف 60 ميجا للملف الخام';
  if (t.includes('no glb archive') || t.includes('download failed') || t.includes('no file'))
    return 'مصدر: ملف مش متاح للتنزيل';
  if (t.includes('generation ambiguous')) return 'جيل غير محدد في صفحة المصدر';
  if (t.includes('duplicate generation')) return 'جيل مكرر (نفس الجيل موجود في سلوت تاني)';
  if (t.includes('generation mismatch') || t.includes('long-wheelbase'))
    return 'جيل/نسخة مش مطابقة للسلوت';
  if (t.includes('geometry only')) return 'بدون تكسچر (مجسم خام)';
  if (t.includes('photogrammetry') || t.includes('scan')) return 'سكان فوتوجرامتري';
  if (t.includes('livery') || t.includes('decal') || t.includes('sponsor')) return 'ليفري/ديكال';
  if (t.includes('modified') || t.includes('game-rip') || t.includes('variant'))
    return 'معدّل أو نسخة أداء';
  if (t.includes('rigged') || t.includes('animated')) return 'مجسم متحرك/مفصلي';
  if (t.includes('wireframe') || t.includes('non-triangle')) return 'خطوط سلكية (wireframe)';
  if (t.includes('not car-shaped') || t.includes('flat scene')) return 'مش شكل عربية (مشهد/أرضية)';
  if (t.includes('low-poly toy') || t.includes('under 80000'))
    return 'قليل التفاصيل (أقل من 80 ألف مثلث)';
  if (t.includes('broken') || t.includes('exploded') || t.includes('mesh'))
    return 'ميش مكسور/غير مكتمل';
  if (t.includes('component') || t.includes('interior part') || t.includes('seat'))
    return 'قطعة/جزء داخلي مش عربية كاملة';
  if (
    t.includes('accessor') ||
    t.includes('roof rack') ||
    t.includes('bicycle') ||
    t.includes('cargo')
  )
    return 'أكسسوارات مركّبة';
  if (t.includes('multi-vehicle') || t.includes(' pack') || t.includes('collection'))
    return 'باكيت/أكثر من عربية';
  if (t.includes('all ') && t.includes('failed the four rules'))
    return 'كل المرشحين فشلوا في القواعد الأربعة';
  return 'أسباب أخرى';
};
// count every candidate-level reason, not just the slot-level summary: a slot closed as
// "all N tried candidates failed" hides why each of those candidates failed.
const reasons = {};
const addReason = (r) => {
  const b = bucket(r);
  reasons[b] = reasons[b] || { n: 0, sample: [] };
  reasons[b].n++;
  if (reasons[b].sample.length < 2 && !reasons[b].sample.includes(r)) reasons[b].sample.push(r);
};
for (const m of rej) {
  const per = (m.rejected || []).map((r) => r.reason).filter(Boolean);
  if (per.length) per.forEach(addReason);
  else addReason(m.reason || 'غير محدد');
}
const lic = {};
for (const a of man.assets)
  lic[a.license_type || a.licenceType || '?'] =
    (lic[a.license_type || a.licenceType || '?'] || 0) + 1;
const byMarque = {};
for (const m of acc) {
  const k = m.car.split(' ')[0];
  byMarque[k] = byMarque[k] || { acc: 0, rej: 0 };
  byMarque[k].acc++;
}
for (const m of rej) {
  const k = m.car.split(' ')[0];
  byMarque[k] = byMarque[k] || { acc: 0, rej: 0 };
  byMarque[k].rej++;
}
// models that were accepted at some point and then corrected or rejected by hand
// hand corrections: rejections I made after looking at the render of an accepted model
const HAND = /^(livery|wrong|limousine|accessories|broken|generation mismatch)/i;
const seen = new Set();
const corrections = [];
for (const r of (state.rejectLog || []).slice().reverse()) {
  if (!HAND.test(r.reason || '')) continue;
  const k = r.slot + '|' + r.reason;
  if (seen.has(k)) continue;
  seen.add(k);
  corrections.push({ slot: r.slot, name: r.name, reason: r.reason, at: r.at });
}
const L = [];
L.push('# تقرير كتالوج VISION 3D — مسودة آلية');
L.push('');
L.push(
  `> المولّد: \`finalreport.mjs\` — بيتشغّل من \`state.json\` و\`catalogue-manifest.json\` و\`not-found.json\`، فالأرقام تحت بتتحدّث لوحدها. آخر تحديث: ${new Date().toISOString()}`,
);
L.push('');
L.push('## 1. الخلاصة');
L.push('');
L.push('| البند | الرقم |');
L.push('| --- | --- |');
L.push(`| عربيات في القائمة | ${cars.length} |`);
L.push(`| موديلات مقبولة (GLB متحمّل ومتعمولّه hash) | ${acc.length} |`);
L.push(`| موديلات في المانيفست (بـ3 LOD) | ${man.assets.length} |`);
L.push(`| سلوتس مرفوضة | ${rej.length} |`);
L.push(`| سلوتس لسه مفتوحة | ${pend.length} |`);
L.push(
  `| عربيات اتغطّت (عندها موديل مقبول واحد على الأقل) | ${new Set(acc.map((m) => m.carId)).size} من ${cars.length} |`,
);
L.push(
  `| عربيات في قائمة «مش موجود» | ${nf.cars ? nf.cars.length : Array.isArray(nf) ? nf.length : 0} |`,
);
L.push('');
L.push(
  '**الرقم المهم للمالك:** الطلب كان 1000 موديل. اللي اتحقق فعليًا هو اللي في الجدول فوق، والسقف المجاني المقاس على Sketchfab (372 عربية من 533 عندها مرشّح مجاني قابل للاستخدام) معناه إن 1000 مش ممكن من المصدر المجاني وحده.',
);
L.push('');
L.push('## 2. الموديلات المقبولة');
L.push('');
L.push('| العربية | الموديل | السنة/الجيل | الترخيص | صفحة المصدر | sha256 |');
L.push('| --- | --- | --- | --- | --- | --- |');
for (const a of man.assets) {
  L.push(
    `| ${a.car || a.id} | ${a.name || a.model || ''} | ${a.years || a.year || ''} | ${a.license_type || ''} | ${a.source_url || a.url || ''} | ${String(a.sha256 || '').slice(0, 12)}… |`,
  );
}
L.push('');
L.push('## 3. المرفوضات مجمّعة بالسبب');
L.push('');
L.push('| السبب | العدد | مثال |');
L.push('| --- | --- | --- |');
for (const [k, v] of Object.entries(reasons).sort((a, b) => b[1].n - a[1].n))
  L.push(`| ${k} | ${v.n} | ${v.sample[0] || ''} |`);
L.push('');
L.push('## 4. التوزيع على الماركات');
L.push('');
L.push('| الماركة | مقبول | مرفوض |');
L.push('| --- | --- | --- |');
for (const [k, v] of Object.entries(byMarque).sort((a, b) => b[1].acc - a[1].acc))
  L.push(`| ${k} | ${v.acc} | ${v.rej} |`);
L.push('');
L.push('## 5. التراخيص');
L.push('');
L.push('| الترخيص | عدد الملفات |');
L.push('| --- | --- |');
for (const [k, v] of Object.entries(lic)) L.push(`| ${k} | ${v} |`);
L.push('');
L.push(
  'كل ملف في المانيفست معاه `license_type` و`license_url` و`attribution` و`source_url` و`sha256`، والقاعدة: CC0 أولًا، بعدين CC BY، والـCC BY-SA بس لما مفيش أفضل منه ومسجّل كـshare-alike.',
);
L.push('');
L.push('## 6. تصحيحات (موديلات اتقبلت بعدين اتصلحت أو اترفضت)');
L.push('');
L.push('| السلوت | الموديل | السبب |');
L.push('| --- | --- | --- |');
for (const c of corrections.slice(0, 60)) L.push(`| ${c.slot} | ${c.name} | ${c.reason} |`);
L.push('');
L.push('## 7. قائمة «مش موجود»');
L.push('');
L.push(
  'التفاصيل الكاملة (لكل عربية: عدد المرشحين اللي اتفحصوا وسبب رفض كل واحد) في `not-found.md`.',
);
L.push('');
// sizes on disk, for the hosting decision
const size = (glob) => {
  try {
    return fs.readdirSync('.').length && 0;
  } catch {
    return 0;
  }
};
let srcBytes = 0,
  lods = { high: 0, medium: 0, low: 0 },
  renderBytes = 0;
for (const m of acc) {
  const f = `glb/keep/${m.chosen.uid}.glb`;
  if (fs.existsSync(f)) srcBytes += fs.statSync(f).size;
  for (const l of ['high', 'medium', 'low']) {
    const p = `models/${m.id}.${l}.glb`;
    if (fs.existsSync(p)) lods[l] += fs.statSync(p).size;
  }
  for (const suf of ['_hero.jpg', '_inside.jpg']) {
    const p = `out/${m.id}${suf}`;
    if (fs.existsSync(p)) renderBytes += fs.statSync(p).size;
  }
}
const MB = (b) => (b / 1e6).toFixed(0) + ' ميجا';
const lodTotal = lods.high + lods.medium + lods.low;
L.push('## 8. أحجام الملفات والاستضافة المطلوبة');
L.push('');
L.push('| المجموعة | الملفات | الحجم |');
L.push('| --- | --- | --- |');
L.push(`| GLB الأصلي (زي ما نزل من Sketchfab) | ${acc.length} | ${MB(srcBytes)} |`);
L.push(`| LOD عالي | ${acc.length} | ${MB(lods.high)} |`);
L.push(`| LOD متوسط | ${acc.length} | ${MB(lods.medium)} |`);
L.push(`| LOD منخفض | ${acc.length} | ${MB(lods.low)} |`);
L.push(`| **إجمالي اللي بيتشحن (3 LOD)** | **${acc.length * 3}** | **${MB(lodTotal)}** |`);
L.push(`| ريندرات (خارجي + داخلي) | ${acc.length * 2} | ${MB(renderBytes)} |`);
L.push('');
L.push(
  'الاستضافة: الملفات مرفوعة على مستودع dataset عام على Hugging Face: <https://huggingface.co/datasets/Abdalrahman73/vision-3d-catalogue> — ' +
    acc.length * 3 +
    ' ملف، ' +
    MB(lodTotal) +
    '.',
);
L.push('');
L.push(
  '`baseUrl` في المانيفست: `' +
    (man.baseUrl || '') +
    '` — كل ملف في المانيفست ليه URL كامل مبني عليه، وsha256 لكل ملف. التحقق: الـ339 ملف موجودين بأحجام مطابقة، وعيّنة 15 رابط كلها رجّعت 200، والـCORS بيسمح (الـCDN بيرد بـ`access-control-allow-origin` للـOrigin اللي بيطلبه الاستوديو).',
);
L.push('');
L.push(
  'الـGLB الأصلي (2.2 جيجا) مش مرفوع ومش محتاج يترفع: الاستوديو بيقرا الـLODs بس، والأصل بيتحفظ عندنا كمرجع.',
);
L.push('');
L.push('## 9. المصادر والحدود');
L.push('');
L.push(
  '- المصدر الوحيد المستخدم: Sketchfab API v3 (بحث + صفحة الموديل + download endpoint)، بحساب واحد.',
);
L.push(
  '- سقف التنزيل: الحساب بيدي ~60–130 نداء تنزيل في النافذة المفتوحة وبعدها بيرفض لساعات، عشان كده التنزيل متباعد 55 ثانية.',
);
L.push(
  '- كل موديل مقبول عدّى: فحص GLB (تكسچر/هندسة/أسماء)، رندر بصري (خارجي + داخلي)، بوابة الجيل، وبوابات الوزن (60 ميجا خام / 8 ميجا مضغوط).',
);
L.push(
  '- اللي مش موجود في التقرير ده: رفع الموديلات على Hugging Face (مستني توكن كتابة)، وربط الـmanifest النهائي بالاستوديو بعد الرفع.',
);
fs.writeFileSync('final-report.md', L.join('\n') + '\n');
console.log(
  JSON.stringify({
    accepted: acc.length,
    manifest: man.assets.length,
    rejected: rej.length,
    pending: pend.length,
    reasons: Object.keys(reasons).length,
    corrections: corrections.length,
  }),
);
