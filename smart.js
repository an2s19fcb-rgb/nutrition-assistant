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

  let PRODUCTS = [];
  function setProducts(list) { PRODUCTS = list || []; }
  const Pr = () => root.Products || (typeof require !== 'undefined' ? (() => { try { return require('./products.js'); } catch (e) { return null; } })() : null);

  // Disease context from the optional modules (only when the module is switched on)
  function disease(a = {}) {
    const m = a.mods || {};
    const dm = m.diabetes && m.diabetes.on ? m.diabetes : null;
    const onc = m.oncology && m.oncology.on ? m.oncology : null;
    return { dm, onc, impact: onc ? (onc.impact || []).filter((x) => x !== 'none') : [], chemo: !!(onc && (onc.treat || []).some((t) => t === 'chemo' || t === 'radio')) };
  }
  // Suitable product: oncology -> ProSure, diabetes -> Glucerna, otherwise Ensure. The user can change it.
  function autoProduct(d) { return d.onc ? 'prosure' : d.dm ? 'glucerna' : 'ensure'; }
  function pickProduct(sm, d) {
    const id = sm && sm.prod && sm.prod !== 'auto' ? sm.prod : autoProduct(d);
    return PRODUCTS.find((p) => p.id === id) || PRODUCTS.find((p) => p.id === autoProduct(d)) || null;
  }

  const MEALS = ['08:00', '14:00', '20:00'], BETWEEN = ['11:00', '17:00', '22:00'];
  const half = (n) => (n === 0.5 ? '½' : n % 1 ? `${Math.floor(n)}½` : String(n));

  // One concise daily plan: meals + supplement placed between meals.
  function plan(sm, o, a = {}) {
    const c = context(o), d = disease(a), f = (sm && sm.f) || [];
    const small = f.includes('poor_intake') || f.includes('low_appetite') || d.impact.length > 0 || (c.ratio !== null && c.ratio < 0.75);
    const wantSupp = f.includes('supplement') || f.includes('poor_intake') || f.includes('weight_loss') || (c.kGap !== null && c.kGap > 0 && f.length > 0);
    const prod = wantSupp ? pickProduct(sm, d) : null, P = Pr();
    const s = prod && P ? P.servingsFor(prod, c.kGap) : null;
    const slots = []; // [time, kind, servings]
    let left = s ? Math.min(s.n, 3) : 0;
    const per = BETWEEN.map(() => 0);
    for (let i = 0; i < 3 && left > 0; i++) { per[i] = Math.min(1, left); left = Math.round((left - per[i]) * 2) / 2; }
    if (left > 0) per[0] += left; // never more than 3 slots; extra goes to the first
    for (let i = 0; i < 3; i++) {
      slots.push([MEALS[i], 'meal']);
      if (per[i]) slots.push([BETWEEN[i], 'supp', per[i]]);
      else if (small || d.dm) slots.push([BETWEEN[i], 'snack']);
    }
    const given = s ? Math.min(s.n, 3) : 0, pp = prod && P ? P.val(prod, 'protein') || 0 : 0, sp = given * pp;
    const pLeft = c.pGap !== null ? Math.max(0, Math.round(c.pGap - sp)) : null;
    return { c, d, small, prod, s, given, slots, pLeft, combo: pLeft ? proteinCombo(pLeft) : [], over3: !!(s && s.n > 3) };
  }

  const TX = {
    en: { title: 'Smart note', find: 'Findings', tgt: 'Target', gap: 'Gap', intake: 'Intake', plan: 'Daily plan', meal: 'Main meal', smeal: 'Small meal', dmeal: 'Meal (½ plate vegetables, ¼ protein, ¼ bread/rice)', snack: 'Snack: dates, custard, milk pudding or nuts', dsnack: 'Snack: laban, yoghurt, a piece of fruit or a few nuts', serving: 'serving', servings: 'servings', addP: 'Add protein', tips: 'Tips', avoid: 'Avoid', foot: 'Proposed plan, needs specialist approval.', espen: 'ESPEN oncology', noGap: 'set the number of servings once intake is entered', over3: 'Gap needs more than 3 servings a day: discuss other nutrition support with the specialist.', prosure2: 'Abbott recommends 2 servings a day for ProSure.' },
    ar: { title: 'ملاحظة ذكية', find: 'الحالات', tgt: 'الهدف', gap: 'العجز', intake: 'المتناول', plan: 'الخطة اليومية', meal: 'وجبة رئيسية', smeal: 'وجبة صغيرة', dmeal: 'وجبة (½ الصحن خضار، ¼ بروتين، ¼ خبز/تمن)', snack: 'خفيفة: تمر، كسترد، محلبي أو مكسرات', dsnack: 'خفيفة: لبن، روب، حبة فاكهة أو شوية مكسرات', serving: 'حصة', servings: 'حصص', addP: 'إضافة بروتين', tips: 'نصائح', avoid: 'يُتجنّب', foot: 'خطة مقترحة، تحتاج موافقة الأخصائي.', espen: 'ESPEN للأورام', noGap: 'عدد الحصص يتحدد بعد إدخال المتناول', over3: 'العجز يحتاج أكثر من 3 حصص يومياً: يُناقش دعم غذائي آخر ويا الأخصائي.', prosure2: 'توصية Abbott لـ ProSure حصتين يومياً.' }
  };
  function tips(p, f, lang) {
    const ar = lang === 'ar', d = p.d, t = [];
    const add = (en, a) => t.push(ar ? a : en);
    if (f.includes('poor_intake') || f.includes('low_appetite')) add('water and tea 30 min away from meals', 'الماي والچاي بعيد عن الوجبة 30 دقيقة');
    if (d.dm) add('same amount of bread/rice at each meal; supplement instead of the snack, not on top of a full meal', 'نفس كمية الخبز/التمن بكل وجبة؛ المكمل بدل الوجبة الخفيفة مو فوك وجبة كاملة');
    if (d.impact.includes('nausea')) add('cold or room-temperature food with mild smell', 'أكل بارد أو بدرجة الغرفة وريحته خفيفة');
    if (d.impact.includes('mouth') || d.impact.includes('swallow')) add('soft, moist food; avoid spicy and acidic', 'أكل طري ورطب؛ بدون حار أو حامض');
    if (d.impact.includes('taste')) add('chicken, eggs or dairy if red meat tastes bad', 'دجاج أو بيض أو ألبان إذا طعم اللحم الأحمر صار مو زين');
    if (d.impact.includes('satiety')) add('liquids between meals, not with them', 'السوائل بين الوجبات مو وياها');
    if (f.includes('weight_loss') || d.impact.includes('wloss')) add('weigh weekly on the same scale', 'وزن أسبوعي على نفس الميزان');
    if (f.includes('increased_req')) add('protein source at every meal', 'مصدر بروتين بكل وجبة');
    add('reassess intake in 3 days', 'إعادة تقييم المتناول بعد 3 أيام');
    return t.slice(0, 4);
  }
  function avoids(p, f, lang) {
    const ar = lang === 'ar', d = p.d, t = [];
    const add = (en, a) => t.push(ar ? a : en);
    if (f.includes('poor_intake') || f.includes('weight_loss') || f.includes('low_appetite')) add('skipping meals', 'ترك الوجبات');
    if (f.includes('poor_intake') || f.includes('weight_loss')) add('"diet" or low-calorie products', 'منتجات "الدايت" أو قليلة السعرات');
    if (d.dm) add('sugar, sweets, juice and sweetened drinks', 'السكر والحلويات والعصير والمشروبات المحلاة');
    if (d.chemo) add('raw or undercooked meat and eggs, unpasteurised dairy', 'اللحم والبيض النيء أو غير المطبوخ زين، الألبان غير المبسترة');
    if (f.includes('low_protein')) add('filling up on tea, bread or sweets only', 'الامتلاء بالچاي أو الخبز أو الحلويات فقط');
    return t;
  }

  function compose(sm, o, lang, dateStr, a = {}) {
    if (!sm || !sm.f || !sm.f.length) return '';
    const T = TX[lang === 'ar' ? 'ar' : 'en'], ar = lang === 'ar', p = plan(sm, o, a), c = p.c, d = p.d;
    const names = sm.f.map((id) => { const x = FINDINGS.find((y) => y.id === id); return x ? (ar ? x.ar : x.en) : id; });
    const pn = (pr) => (ar ? pr.ar : pr.name);
    let s = `${T.title}${dateStr ? ' · ' + dateStr : ''}\n${T.find}: ${names.join(ar ? '، ' : '; ')}\n`;
    const head = [];
    if (c.total) head.push(`${T.tgt} ${fmt(c.total)} kcal · ${c.protein ? fmt(c.protein) : '—'} ${ar ? 'غم بروتين' : 'g protein'}${o.basis === 'espen' ? ` (${T.espen})` : ''}`);
    if (c.kGap !== null) head.push(`${T.gap} ${fmt(c.kGap)} kcal · ${c.pGap ?? '—'} ${ar ? 'غم' : 'g'}`);
    if (head.length) s += head.join(' | ') + '\n';
    s += `\n${T.plan}${p.prod ? ` (${pn(p.prod)})` : ''}:\n`;
    for (const [time, kind, n] of p.slots) {
      let line;
      if (kind === 'meal') line = d.dm ? T.dmeal : p.small ? T.smeal : T.meal;
      else if (kind === 'snack') line = d.dm ? T.dsnack : T.snack;
      else {
        const P = Pr(), kc = P ? P.val(p.prod, 'kcal') : null, pr = P ? P.val(p.prod, 'protein') : null;
        line = `${pn(p.prod)} ${half(n)} ${n > 1 ? T.servings : T.serving}` + (kc ? ` (${fmt(kc * n)} kcal${pr ? ', ' + fmt(pr * n, 1) + ' g' : ''})` : '');
      }
      s += `${time}  ${line}\n`;
    }
    if (p.prod && !p.s) s += `${pn(p.prod)}: ${T.noGap}\n`;
    if (p.over3) s += T.over3 + '\n';
    if (p.prod && p.prod.id === 'prosure' && (!p.s || p.s.n < 2)) s += T.prosure2 + '\n';
    if (p.combo.length) s += `${T.addP}: ` + p.combo.map((x) => (x.f.piece ? `${x.q} ${ar ? 'بيضة' : 'eggs'}` : `${x.q} g ${ar ? x.f.ar : x.f.en}`) + ` (${x.p} g)`).join(' + ') + '\n';
    const tp = tips(p, sm.f, lang), av = avoids(p, sm.f, lang);
    if (tp.length) s += `\n${T.tips}: ${tp.join(ar ? '؛ ' : '; ')}.`;
    if (av.length) s += `\n${T.avoid}: ${av.join(ar ? '؛ ' : '; ')}.`;
    return s + `\n\n${T.foot}`;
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

  const api = { setProducts, FINDINGS, context, suggest, compose, plan, disease, autoProduct, proteinCombo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Smart = api;
})(typeof self !== 'undefined' ? self : this);
