/* Smart Notes: finding templates -> patient-specific nutrition recommendations (proposals for specialist approval).
   Rule-based, runs on the device, and learns defaults from the user's previous records. Pure functions. */
(function (root) {
  'use strict';
  const Calc = root.Calc || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d });

  const FINDINGS = [
    { id: 'poor_intake', en: 'Poor oral intake', ar: 'ضعف المتناول الفموي' },
    { id: 'low_appetite', en: 'Reduced appetite', ar: 'قلة الشهية' },
    { id: 'increased_req', en: 'Increased nutritional requirements', ar: 'زيادة الاحتياجات الغذائية' },
    { id: 'weight_loss', en: 'Unintentional weight loss', ar: 'نقص وزن غير مقصود' },
    { id: 'low_protein', en: 'Inadequate protein intake', ar: 'نقص تناول البروتين' },
    { id: 'supplement', en: 'Nutritional supplementation required', ar: 'الحاجة لمكمل غذائي' }
  ];

  // Numbers the recommendations are built from
  function context(o) {
    const ratio = o.total && o.intake !== null ? o.intake / o.total : null;
    const kGap = o.balance !== null ? Math.max(0, Math.round(o.balance)) : null;
    const pGap = o.proteinBalance !== null ? Math.max(0, Math.round(o.proteinBalance)) : null;
    let meals = 5, every = 3, plan = 'mixed';
    if (ratio !== null && ratio < 0.5) { meals = 6; every = 2.5; plan = 'small'; }
    else if (ratio !== null && ratio >= 0.75) { plan = 'main'; }
    const times = []; for (let i = 0; i < meals; i++) { const t = 7 + i * every; times.push(`${Math.floor(t)}:${t % 1 ? '30' : '00'}`); }
    return { ratio, kGap, pGap, meals, every, plan, times, total: o.total, protein: o.protein, intakeP: o.intakeP };
  }

  // Protein foods from the sheet to close a protein gap (uses sheet values only)
  function proteinCombo(gap) {
    if (!gap || gap <= 0) return [];
    const F = (id) => Calc.FOODS.find((f) => f.id === id);
    const out = []; let rem = gap;
    if (rem >= 20) { const c = F('chicken_breast'); out.push({ f: c, q: 100, p: c.protein }); rem -= c.protein; }
    if (rem >= 15) { const c = F('fish'); out.push({ f: c, q: 100, p: c.protein }); rem -= c.protein; }
    if (rem > 0) { const e = F('egg_1'); const n = Math.min(3, Math.ceil(rem / e.protein)); out.push({ f: e, q: n, p: Calc.round(n * e.protein, 1) }); rem -= n * e.protein; }
    return out;
  }

  // Lines per finding: [id, kind ('rec'|'avoid'), en(c), ar(c)]
  const L = {
    poor_intake: [
      ['meals', 'rec', (c) => mealsEn(c), (c) => mealsAr(c)],
      ['dense', 'rec', () => 'Start each meal with the energy-dense part (rice cooked with oil, bread with koshta or olive oil, eggs, dates).', () => 'يبدأ كل وجبة بالجزء الغني بالطاقة (تمن مطبوخ بالزيت، خبز مع قيمر أو زيت زيتون، بيض، تمر).'],
      ['fluids', 'rec', () => 'Keep water and tea away from meals (30 minutes before and after) so fluids do not fill the stomach.', () => 'إبعاد الماي والچاي عن الوجبة (30 دقيقة قبل وبعد) حتى ما تملي المعدة.'],
      ['chart', 'rec', () => 'Record what is eaten at each meal for 3 days, then reassess intake.', () => 'تسجيل الأكل بكل وجبة لمدة 3 أيام ثم إعادة تقييم المتناول.'],
      ['ons', 'rec', (c) => `Oral nutritional supplement between meals to close the gap of about ${gapK(c)} kcal/day (product and servings per specialist).`, (c) => `مكمل غذائي فموي بين الوجبات لتغطية عجز حوالي ${gapK(c)} سعرة/يوم (المنتج وعدد الحصص حسب الأخصائي).`],
      ['avoid', 'avoid', () => 'Skipping meals, low-calorie or “diet” products, filling up on broth or tea.', () => 'ترك الوجبات، المنتجات قليلة السعرات أو "دايت"، الامتلاء بالشوربة أو الچاي.']
    ],
    low_appetite: [
      ['meals', 'rec', (c) => mealsEn(c), (c) => mealsAr(c)],
      ['best', 'rec', () => 'Offer the largest meal when appetite is best (usually breakfast).', () => 'تقديم أكبر وجبة بوقت أفضل شهية (عادة الفطور).'],
      ['snacks', 'rec', () => 'Keep easy snacks between meals: dates, custard, milk pudding (mohallabiah), nuts if chewing is safe.', () => 'وجبات خفيفة سهلة بين الوجبات: تمر، كسترد، محلبي، مكسرات إذا المضغ آمن.'],
      ['smell', 'rec', () => 'Small portions on the plate; cold or room-temperature foods with mild smell are better tolerated.', () => 'كميات صغيرة بالصحن؛ الأكل البارد أو بدرجة الغرفة وريحته خفيفة يتقبله المريض أكثر.'],
      ['meds', 'rec', () => 'Ask the physician to review symptoms or medications that reduce appetite (nausea, pain, constipation).', () => 'مراجعة الطبيب للأعراض أو الأدوية اللي تقلل الشهية (غثيان، ألم، إمساك).'],
      ['avoid', 'avoid', () => 'Heavy greasy meals, large portions, drinking with meals.', () => 'الوجبات الدسمة الثقيلة، الكميات الكبيرة، الشرب ويا الأكل.']
    ],
    increased_req: [
      ['target', 'rec', (c) => `Daily target from this assessment: ${c.total ? fmt(c.total) : '—'} kcal and ${c.protein ? fmt(c.protein, 1) : '—'} g protein.`, (c) => `الهدف اليومي حسب هذا التقييم: ${c.total ? fmt(c.total) : '—'} سعرة و ${c.protein ? fmt(c.protein, 1) : '—'} غم بروتين.`],
      ['dist', 'rec', (c) => `Spread protein over the day: about ${c.protein ? fmt(c.protein / 3) : '—'} g at each of the 3 main meals.`, (c) => `توزيع البروتين على اليوم: حوالي ${c.protein ? fmt(c.protein / 3) : '—'} غم بكل وجبة رئيسية من الثلاث.`],
      ['each', 'rec', () => 'Include a protein source in every meal (eggs, chicken, fish, meat, foul).', () => 'مصدر بروتين بكل وجبة (بيض، دجاج، سمك، لحم، فول).'],
      ['ons', 'rec', () => 'If intake stays below 75% of the target, start an oral supplement between meals.', () => 'إذا بقى المتناول أقل من 75% من الهدف، يبدأ مكمل غذائي فموي بين الوجبات.'],
      ['reassess', 'rec', () => 'Reassess requirements when the clinical condition changes (infection, surgery, burns).', () => 'إعادة حساب الاحتياج عند تغيّر الحالة السريرية (التهاب، عملية، حروق).'],
      ['avoid', 'avoid', () => 'Long fasting periods, e.g. NPO longer than needed around procedures.', () => 'فترات الصيام الطويلة، مثل NPO أطول من اللازم قبل وبعد الإجراءات.']
    ],
    weight_loss: [
      ['weigh', 'rec', () => 'Weigh weekly (same scale, same time); record usual weight to calculate % weight loss.', () => 'وزن أسبوعي (نفس الميزان ونفس الوقت)؛ تسجيل الوزن المعتاد لحساب نسبة النقص.'],
      ['dense', 'rec', () => 'Energy- and protein-dense meals, plus an oral supplement twice a day between meals.', () => 'وجبات غنية بالطاقة والبروتين، مع مكمل غذائي فموي مرتين يومياً بين الوجبات.'],
      ['refeed', 'rec', () => 'If intake has been very low for more than 5 days, increase gradually and monitor (refeeding risk); discuss with the specialist.', () => 'إذا كان المتناول قليل جداً لأكثر من 5 أيام، تكون الزيادة تدريجية مع المراقبة (خطر متلازمة إعادة التغذية)؛ يُناقش مع الأخصائي.'],
      ['refer', 'rec', () => 'Refer to the physician to investigate the cause of weight loss.', () => 'إحالة للطبيب لمعرفة سبب نقص الوزن.'],
      ['avoid', 'avoid', () => 'Any weight-reducing diet or food restriction.', () => 'أي رجيم أو تقييد للأكل.']
    ],
    low_protein: [
      ['gap', 'rec', (c) => `Protein gap: about ${c.pGap ?? '—'} g/day (target ${c.protein ? fmt(c.protein, 1) : '—'} g, current ${c.intakeP !== null && c.intakeP !== undefined ? fmt(c.intakeP, 1) : '—'} g).`, (c) => `نقص البروتين: حوالي ${c.pGap ?? '—'} غم/يوم (الهدف ${c.protein ? fmt(c.protein, 1) : '—'} غم، الحالي ${c.intakeP !== null && c.intakeP !== undefined ? fmt(c.intakeP, 1) : '—'} غم).`],
      ['foods', 'rec', (c) => comboEn(c), (c) => comboAr(c)],
      ['hbv', 'rec', () => 'Prefer high biological value protein (marked * on the sheet): eggs, chicken, fish, meat, dairy.', () => 'الأفضلية للبروتين عالي القيمة الحيوية (المعلّم * بالشيت): بيض، دجاج، سمك، لحم، ألبان.'],
      ['renal', 'rec', () => 'Confirm kidney and liver function with the physician before increasing protein.', () => 'التأكد من وظائف الكلى والكبد ويا الطبيب قبل زيادة البروتين.'],
      ['avoid', 'avoid', () => 'Replacing protein foods with tea, sweets or bread only.', () => 'تعويض البروتين بالچاي أو الحلويات أو الخبز فقط.']
    ],
    supplement: [
      ['cover', 'rec', (c) => `Supplement to cover about ${gapK(c)} kcal and ${c.pGap ?? '—'} g protein per day (current gap).`, (c) => `مكمل لتغطية حوالي ${gapK(c)} سعرة و ${c.pGap ?? '—'} غم بروتين يومياً (العجز الحالي).`],
      ['timing', 'rec', () => 'Give between meals, at least 1 hour before or after a main meal, so it adds to food rather than replacing it.', () => 'يُعطى بين الوجبات، ساعة على الأقل قبل أو بعد الوجبة الرئيسية، حتى يضيف على الأكل مو يعوّضه.'],
      ['servings', 'rec', (c) => servingsTxt(c, 'en'), (c) => servingsTxt(c, 'ar')],
      ['choice', 'rec', () => 'Product chosen by the specialist according to the condition (e.g. diabetes, oncology).', () => 'اختيار المنتج من الأخصائي حسب الحالة (مثل السكري أو الأورام).'],
      ['sip', 'rec', () => 'Sip slowly over 20–30 minutes; store opened product as the label instructs.', () => 'يُشرب ببطء خلال 20–30 دقيقة؛ يُحفظ بعد الفتح حسب تعليمات العبوة.'],
      ['avoid', 'avoid', () => 'Using the supplement as a full meal replacement unless prescribed.', () => 'استخدام المكمل بدل وجبة كاملة إلا إذا وُصف هيچ.']
    ]
  };
  let PRODUCTS = [];
  function setProducts(list) { PRODUCTS = list || []; }
  function servingsTxt(c, lang) {
    const P = root.Products || (typeof require !== 'undefined' ? (() => { try { return require('./products.js'); } catch (e) { return null; } })() : null);
    const opts = P && c.kGap ? PRODUCTS.map((p) => ({ p, s: P.servingsFor(p, c.kGap) })).filter((x) => x.s) : [];
    if (!opts.length) return lang === 'ar' ? 'عدد الحصص = عجز السعرات ÷ سعرات الحصة للمنتج المختار.' : 'Number of servings = kcal gap ÷ kcal per serving of the chosen product.';
    const list = opts.map(({ p, s }) => lang === 'ar' ? `${p.ar}: ${s.n} حصة/يوم (${fmt(s.kcal)} سعرة${s.protein !== null ? '، ' + s.protein + ' غم بروتين' : ''})` : `${p.name}: ${s.n} servings/day (${fmt(s.kcal)} kcal${s.protein !== null ? ', ' + s.protein + ' g protein' : ''})`);
    const big = Math.min(...opts.map((x) => x.s.n)) > 3;
    return (lang === 'ar' ? `لتغطية عجز ${fmt(c.kGap)} سعرة، الخيارات: ` : `To cover the ${fmt(c.kGap)} kcal gap, options: `) + list.join(lang === 'ar' ? '؛ ' : '; ') + (lang === 'ar' ? '. الاختيار والعدد النهائي حسب الأخصائي.' : '. Final product and number per specialist.')
      + (big ? (lang === 'ar' ? ' تنبيه: أكثر من 3 حصص يومياً صعب تحقيقه عادة؛ يُناقش مع الأخصائي إذا العجز يحتاج دعم غذائي آخر غير المكمل الفموي.' : ' Note: more than 3 servings a day is usually hard to achieve; discuss with the specialist whether the gap needs nutrition support beyond oral supplements.') : '');
  }
  function gapK(c) { return c.kGap === null ? '—' : fmt(c.kGap); }
  function mealsEn(c) { return c.plan === 'main' ? `3 main meals + 2 snacks, every ${c.every} h (${c.times.join(', ')}).` : `${c.meals} small meals a day, every ${c.every} h (${c.times.join(', ')}).`; }
  function mealsAr(c) { return c.plan === 'main' ? `3 وجبات رئيسية + 2 خفيفة، كل ${c.every} ساعة (${c.times.join('، ')}).` : `${c.meals} وجبات صغيرة باليوم، كل ${c.every} ساعة (${c.times.join('، ')}).`; }
  function comboEn(c) {
    if (c.pGap === 0) return 'Protein target is currently met; keep a protein source in each meal.';
    const cb = proteinCombo(c.pGap); if (!cb.length) return 'Add one protein food to each meal (complete intake to calculate exact amounts).';
    return 'For example add: ' + cb.map((x) => `${x.f.piece ? x.q + ' × ' + x.f.en.replace('1 ', '') : x.q + ' g ' + x.f.en} (${x.p} g)`).join(' + ') + ` ≈ ${fmt(cb.reduce((a, x) => a + x.p, 0), 1)} g protein (sheet values).`;
  }
  function comboAr(c) {
    if (c.pGap === 0) return 'هدف البروتين متحقق حالياً؛ يستمر مصدر بروتين بكل وجبة.';
    const cb = proteinCombo(c.pGap); if (!cb.length) return 'إضافة مصدر بروتين لكل وجبة (أكمل المتناول حتى تنحسب الكميات بالضبط).';
    return 'مثلاً إضافة: ' + cb.map((x) => `${x.f.piece ? x.q + ' بيضة' : x.q + ' غم ' + x.f.ar} (${x.p} غم)`).join(' + ') + ` ≈ ${fmt(cb.reduce((a, x) => a + x.p, 0), 1)} غم بروتين (قيم الشيت).`;
  }

  function lines(fid, o) {
    const c = context(o);
    return (L[fid] || []).map(([id, kind, en, ar]) => ({ id: fid + '.' + id, kind, en: en(c), ar: ar(c) }));
  }

  // --- learning from previous records ---
  const band = (o) => { const c = context(o); return c.ratio === null ? 'na' : c.ratio < 0.5 ? 'lt50' : c.ratio < 0.75 ? 'lt75' : 'ge75'; };
  const injGroup = (a) => { const x = Calc.INJURY.find((i) => i.id === a.injury); return x ? x.group : 'na'; };
  function similar(a, o, history) {
    const g = injGroup(a), b = band(o);
    return history.filter((h) => h.a && h.a.smart && h.a.smart.f && h.a.smart.f.length && injGroup(h.a) === g && band(Calc.compute(h.a)) === b);
  }

  // Which findings to suggest, and why
  function suggest(a, o, history = []) {
    const out = {};
    const c = context(o);
    if (!a.npo && c.ratio !== null && c.ratio < 0.75) { out.poor_intake = 'data'; out.supplement = 'data'; }
    if (o.inj !== null && o.inj > 1) out.increased_req = 'data';
    if (o.proteinBalance !== null && o.protein && o.intakeP !== null && o.intakeP < 0.8 * o.protein) out.low_protein = 'data';
    const ap = { inf_moderate: 1, inf_severe: 1, tr_head: 1, bu_40: 1, bu_100: 1, su_major: 1 };
    if (ap[a.injury] || Calc.num(a.age) >= 75) out.low_appetite = 'data';
    const sim = similar(a, o, history);
    if (sim.length >= 3) {
      for (const f of FINDINGS) {
        const n = sim.filter((h) => h.a.smart.f.includes(f.id)).length;
        if (n / sim.length >= 0.5 && !out[f.id]) out[f.id] = 'history';
      }
    }
    return { map: out, similarCount: sim.length };
  }

  // Lines the user usually unticks, and their own additions, learned from previous notes with this finding
  function learned(fid, history = []) {
    const used = history.filter((h) => h.a && h.a.smart && h.a.smart.f && h.a.smart.f.includes(fid));
    const off = {};
    if (used.length >= 3) {
      for (const [id] of L[fid]) {
        const key = fid + '.' + id, n = used.filter((h) => h.a.smart.off && h.a.smart.off[key]).length;
        if (n / used.length >= 0.6) off[key] = true;
      }
    }
    const counts = new Map();
    for (const h of used) for (const t of String((h.a.smart.extra || {})[fid] || '').split('\n').map((s) => s.trim()).filter(Boolean)) counts.set(t, (counts.get(t) || 0) + 1);
    const extras = [...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([t]) => t);
    return { off, extras, n: used.length };
  }

  function compose(sm, o, lang, dateStr) {
    if (!sm || !sm.f || !sm.f.length) return '';
    const T = lang === 'ar'
      ? { title: 'ملاحظة ذكية', find: 'الحالات', rec: 'التوصيات المقترحة (تخضع لموافقة الأخصائي)', avoid: 'يُتجنّب', other: 'إضافات' }
      : { title: 'Smart note', find: 'Findings', rec: 'Proposed recommendations (subject to specialist approval)', avoid: 'Avoid', other: 'Additional' };
    const recs = [], avoid = [], extra = [];
    const seen = new Set();
    for (const fid of sm.f) {
      for (const ln of lines(fid, o)) {
        if (sm.off && sm.off[ln.id]) continue;
        const txt = lang === 'ar' ? ln.ar : ln.en; if (seen.has(txt)) continue; seen.add(txt);
        (ln.kind === 'avoid' ? avoid : recs).push(txt);
      }
      for (const t of String((sm.extra || {})[fid] || '').split('\n').map((s) => s.trim()).filter(Boolean)) if (!seen.has(t)) { seen.add(t); extra.push(t); }
    }
    const names = sm.f.map((id) => { const f = FINDINGS.find((x) => x.id === id); return f ? (lang === 'ar' ? f.ar : f.en) : id; });
    let s = `${T.title}${dateStr ? ' · ' + dateStr : ''}\n${T.find}: ${names.join('; ')}\n\n${T.rec}:\n` + recs.map((x) => '• ' + x).join('\n');
    if (extra.length) s += `\n\n${T.other}:\n` + extra.map((x) => '• ' + x).join('\n');
    if (avoid.length) s += `\n\n${T.avoid}:\n` + avoid.map((x) => '• ' + x).join('\n');
    return s;
  }

  const api = { setProducts, FINDINGS, context, lines, suggest, learned, compose, proteinCombo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Smart = api;
})(typeof self !== 'undefined' ? self : this);
