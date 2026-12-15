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
    const glu = prod && prod.id === 'glucerna' && P && P.glucernaMode ? P.glucernaMode(o.bmi) : null;
    if (glu) {
      const n = P.GLU_N[glu], kc = P.val(prod, 'kcal'), s = { n, kcal: kc ? n * kc : null, protein: P.val(prod, 'protein') ? n * P.val(prod, 'protein') : null };
      const slots = glu === 'under' ? [[MEALS[0], 'meal'], [BETWEEN[0], 'supp', 1], [MEALS[1], 'meal'], [BETWEEN[1], 'snack'], [MEALS[2], 'meal'], [BETWEEN[2], 'supp', 1]]
        : glu === 'normal' ? [[MEALS[0], 'partial', 1], [BETWEEN[0], 'snack'], [MEALS[1], 'meal'], [BETWEEN[1], 'snack'], [MEALS[2], 'meal']]
        : [[MEALS[0], 'repMeal', 1], [MEALS[1], 'meal'], [BETWEEN[1], 'repSnack', 1], [MEALS[2], 'meal']];
      const pp = P.val(prod, 'protein') || 0, pLeft = c.pGap !== null ? Math.max(0, Math.round(c.pGap - n * pp)) : null;
      return { c, d, small, prod, s, given: n, slots, pLeft, combo: pLeft ? proteinCombo(pLeft) : [], over3: false, glu };
    }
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


  // Extra diabetes lines from the Abbott Glucerna material; pathway decided by Mods.dmPath from the entered data.
  // Only claims that match the studied population are written (no myo-inositol claims, no "stable in 4 weeks").
  function dmLines(a, o, prod, lang) {
    const ar = lang === 'ar', m = a.mods || {}, dm = m.diabetes && m.diabetes.on ? m.diabetes : null, onc = !!(m.oncology && m.oncology.on), out = [];
    const isDm = !!dm || (prod && prod.id === 'glucerna');
    const add = (en, x) => out.push(ar ? x : en);
    const M = root.Mods || (typeof require !== 'undefined' ? (() => { try { return require('./modules.js'); } catch (e) { return null; } })() : null);
    const pw = dm && M && M.dmPath ? M.dmPath(dm, a) : null;
    if (pw === 'w4') add('4-week plan (newly diagnosed type 2, no medicine; Peng 2019): follow this daily plan for 4 weeks with Glucerna as above; review glucose readings with the physician after 4 weeks; HbA1c after 3 months. Aim: steadier glucose within the day.',
      'خطة 4 أسابيع (سكري نوع ثاني جديد بدون علاج؛ Peng 2019): نفس هالخطة يومياً لمدة 4 أسابيع وجلوسيرنا مثل ما مكتوب؛ مراجعة قراءات السكر ويا الطبيب بعد 4 أسابيع، والتراكمي بعد 3 أشهر. الهدف: سكر أثبت خلال اليوم.');
    else if (pw === 'ow') add('Type 2 with BMI ≥ 23 (Chee 2017): walk 150 min a week if the physician allows; HbA1c review after 3 months.', 'نوع ثاني مع BMI ≥ 23 (Chee 2017): مشي 150 دقيقة بالأسبوع إذا الطبيب يسمح؛ مراجعة التراكمي بعد 3 أشهر.');
    if (dm && prod && prod.id === 'ensure') add('Diabetic patient: Glucerna raises glucose after a serving less than Ensure (Devitt 2013).', 'مريض سكري: جلوسيرنا يرفع السكر بعد الحصة أقل من انشور (Devitt 2013).');
    if (isDm && onc) add('Diabetes with cancer: more healthy fat and less carbohydrate (cancer nutrition guidelines, ProSure slides p.12).', 'سكري مع سرطان: دهون صحية أكثر ونشويات أقل (إرشادات تغذية السرطان، ملف بروشور ص12).');
    return out;
  }

  const TX = {
    en: { title: 'Smart note', find: 'Findings', tgt: 'Target', gap: 'Gap', intake: 'Intake', plan: 'Daily plan', meal: 'Main meal', smeal: 'Small meal', dmeal: 'Meal (½ plate vegetables, ¼ protein, ¼ bread/rice)', snack: 'Snack: dates, custard, milk pudding or nuts', dsnack: 'Snack: laban, yoghurt, a piece of fruit or a few nuts', serving: 'serving', servings: 'servings', addP: 'Add protein', tips: 'Tips', avoid: 'Avoid', foot: 'Proposed plan, needs specialist approval.', espen: 'ESPEN oncology', noGap: 'set the number of servings once intake is entered', over3: 'Gap needs more than 3 servings a day: discuss other nutrition support with the specialist.', prosure2: 'Abbott recommends 2 servings a day for ProSure.', prepMissing: 'preparation amount missing: add scoops / water in Products', routeQ: 'choose: oral fluids or N.G tube', ng: 'fluids by N.G tube', oralLiq: 'oral fluids only', nothing: 'nothing by mouth', nothingPlan: 'Nothing by mouth: no oral plan. Nutrition support (enteral / parenteral) as the physician decides; reassess daily.', liqPlan: 'Fluid plan', viaNg: 'by N.G tube', soupNote: '(not counted: no value in the sheet)', total: 'Total', over6: 'Gap needs more than 6 servings a day: discuss enteral formula / other support with the specialist.', wm: 'Weight management', approved: 'approved', proposed: 'proposed', wmNeed: 'Complete the lifestyle and the basic data to build the plan.', supp: 'Supplement', ckdSupp: 'none added automatically (kidney disease): specialist to choose', day1: 'Day 1 of the weekly plan', dayTotal: 'Day total', weekNote: 'Full 7-day table in the Weight management section and the report.', repMeal: 'Breakfast replacement', repSnack: 'Snack replacement', partial: 'Partial breakfast replacement', gluUnder: 'Glucerna plan for BMI < 18.5: supplement mid-morning and evening supper', gluNormal: 'Glucerna plan for BMI 18.5–22.9: partial breakfast replacement', gluOver: 'Glucerna plan for BMI ≥ 23: replaces breakfast and the afternoon snack' },
    ar: { title: 'ملاحظة ذكية', find: 'الحالات', tgt: 'الهدف', gap: 'العجز', intake: 'المتناول', plan: 'الخطة اليومية', meal: 'وجبة رئيسية', smeal: 'وجبة صغيرة', dmeal: 'وجبة (½ الصحن خضار، ¼ بروتين، ¼ خبز/تمن)', snack: 'خفيفة: تمر، كسترد، محلبي أو مكسرات', dsnack: 'خفيفة: لبن، روب، حبة فاكهة أو شوية مكسرات', serving: 'حصة', servings: 'حصص', addP: 'إضافة بروتين', tips: 'نصائح', avoid: 'يُتجنّب', foot: 'خطة مقترحة، تحتاج موافقة الأخصائي.', espen: 'ESPEN للأورام', noGap: 'عدد الحصص يتحدد بعد إدخال المتناول', over3: 'العجز يحتاج أكثر من 3 حصص يومياً: يُناقش دعم غذائي آخر ويا الأخصائي.', prosure2: 'توصية Abbott لـ ProSure حصتين يومياً.', prepMissing: 'كمية التحضير ناقصة: أضف السكوبات / الماي بتبويب المنتجات', routeQ: 'اختار: سوائل فموي أو N.G tube', ng: 'سوائل عن طريق N.G tube', oralLiq: 'سوائل فموي فقط', nothing: 'لا شيء بالفم', nothingPlan: 'لا شيء بالفم: ماكو خطة فموية. الدعم الغذائي (أنبوبي / وريدي) حسب قرار الطبيب؛ إعادة تقييم يومياً.', liqPlan: 'خطة السوائل', viaNg: 'عن طريق N.G tube', soupNote: '(ما محسوبة: ما إلها قيمة بالشيت)', total: 'المجموع', over6: 'العجز يحتاج أكثر من 6 حصص يومياً: يُناقش محلول أنبوبي / دعم آخر ويا الأخصائي.', wm: 'إدارة الوزن', approved: 'موافق عليها', proposed: 'مقترحة', wmNeed: 'أكمل اللايف ستايل والبيانات الأساسية حتى تنبني الخطة.', supp: 'المكمل', ckdSupp: 'ما انضاف تلقائياً (مرض كلى): الأخصائي يختار', day1: 'اليوم الأول من الخطة الأسبوعية', dayTotal: 'مجموع اليوم', weekNote: 'جدول الـ 7 أيام كامل بقسم إدارة الوزن وبالتقرير.', repMeal: 'بدل الفطور', repSnack: 'بدل السناك', partial: 'بدل جزء من الفطور', gluUnder: 'خطة جلوسيرنا لـ BMI أقل من 18.5: مكمل بالضحى وبالعشاء المتأخر', gluNormal: 'خطة جلوسيرنا لـ BMI 18.5–22.9: بدل جزء من الفطور', gluOver: 'خطة جلوسيرنا لـ BMI 23 وأكثر: بدل الفطور وبدل سناك العصر' }
  };
  function tips(p, f, lang) {
    const ar = lang === 'ar', d = p.d, t = [];
    const add = (en, a) => t.push(ar ? a : en);
    if (f.includes('poor_intake') || f.includes('low_appetite')) add('water and tea 30 min away from meals', 'الماي والچاي بعيد عن الوجبة 30 دقيقة');
    if (d.dm) add('same amount of bread/rice at each meal; supplement instead of the snack, not on top of a full meal', 'نفس كمية الخبز/التمن بكل وجبة؛ المكمل بدل الوجبة الخفيفة مو فوك وجبة كاملة');
    if (d.dm && d.dm.rx === 'insulin') add('do not skip meals (insulin: risk of low glucose)', 'لا يترك وجبة (أنسولين: خطر هبوط السكر)');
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
    if (d.dm) add('large portions of white rice, white bread or boiled potato (high GI)', 'كميات كبيرة من التمن الأبيض والخبز الأبيض والبطاطا المسلوقة (مؤشر جلايسيمي عالي)');
    if (d.chemo) add('raw or undercooked meat and eggs, unpasteurised dairy', 'اللحم والبيض النيء أو غير المطبوخ زين، الألبان غير المبسترة');
    if (f.includes('low_protein')) add('filling up on tea, bread or sweets only', 'الامتلاء بالچاي أو الخبز أو الحلويات فقط');
    return t;
  }

  function composeGeneral(sm, o, lang, dateStr, a = {}) {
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
      else if (kind === 'partial') line = `${T.partial}: ${suppLine(p.prod, n, lang)} + ${ar ? 'نص فطور (بيضة وخبز أسمر وخضار)' : 'half a breakfast (egg, brown bread, vegetables)'}`;
      else if (kind === 'repMeal' || kind === 'repSnack') line = `${kind === 'repMeal' ? T.repMeal : T.repSnack}: ${suppLine(p.prod, n, lang)}`;
      else {
        line = suppLine(p.prod, n, lang);
      }
      s += `${time}  ${line}\n`;
    }
    if (p.glu) s += `${T['glu' + p.glu[0].toUpperCase() + p.glu.slice(1)]}.\n`;
    for (const x of dmLines(a, o, p.prod, lang)) s += x + '\n';
    if (p.prod && !p.s) s += `${pn(p.prod)}: ${T.noGap}\n`;
    if (p.over3) s += T.over3 + '\n';
    if (p.prod && p.prod.id === 'prosure' && (!p.s || p.s.n < 2)) s += T.prosure2 + '\n';
    if (p.combo.length) s += `${T.addP}: ` + p.combo.map((x) => (x.f.piece ? `${x.q} ${ar ? 'بيضة' : 'eggs'}` : `${x.q} g ${ar ? x.f.ar : x.f.en}`) + ` (${x.p} g)`).join(' + ') + '\n';
    const tp = tips(p, sm.f, lang), av = avoids(p, sm.f, lang);
    if (tp.length) s += `\n${T.tips}: ${tp.join(ar ? '؛ ' : '; ')}.`;
    if (av.length) s += `\n${T.avoid}: ${av.join(ar ? '؛ ' : '; ')}.`;
    return s + `\n\n${T.foot}`;
  }

  // Supplement line: "Ensure 1 serving = 6 scoops + 195 ml water (230 kcal, 8.6 g)"; preparation only from the product library
  function suppLine(prod, n, lang) {
    const ar = lang === 'ar', P = Pr(), kc = P ? P.val(prod, 'kcal') : null, pr = P ? P.val(prod, 'protein') : null, T = TX[ar ? 'ar' : 'en'];
    const pp = P && P.prep ? P.prep(prod, n, lang) : { text: '', missing: [] };
    const prep = pp.text ? ` = ${pp.text}` : '';
    const miss = pp.missing.length ? ` [${T.prepMissing}]` : '';
    return `${ar ? prod.ar : prod.name} ${half(n)} ${n > 1 ? T.servings : T.serving}${prep}` + (kc ? ` (${fmt(kc * n)} kcal${pr ? ', ' + fmt(pr * n, 1) + (ar ? ' غم' : ' g') : ''})` : '') + miss;
  }

  // --- NPO: fluids only, by mouth or N.G tube; meals become soups ---
  const SOUPS = [
    { en: 'lentil soup', ar: 'شوربة عدس' }, { en: 'chicken and vegetable soup', ar: 'شوربة دجاج بالخضار' }, { en: 'barley soup', ar: 'شوربة شعير' },
    { en: 'vegetable soup', ar: 'شوربة خضار' }, { en: 'vermicelli soup with chicken stock', ar: 'شوربة لسان عصفور بمرق الدجاج' }
  ];
  function liquid(sm, o, a = {}) {
    const route = a.npoRoute || '', d = disease(a), P = Pr();
    const prod = pickProduct(sm, d);
    const gap = o.balance !== null && o.balance !== undefined ? Math.max(0, Math.round(o.balance)) : o.total ? Math.round(o.total) : null;
    const s = prod && P && gap ? P.servingsFor(prod, gap) : null;
    const n = s ? Math.min(s.n, 6) : 0;
    const times = route === 'ng' ? ['08:00', '11:00', '14:00', '17:00', '20:00', '23:00'] : ['08:00', '11:00', '14:00', '17:00', '20:00', '22:00'];
    const suppT = route === 'ng' ? times : ['11:00', '17:00', '22:00'];
    const per = suppT.map(() => 0); let left = n;
    for (let k = 0; left > 0 && k < 24; k++) { const i = k % suppT.length; const add = Math.min(0.5, left); per[i] += add; left = Math.round((left - add) * 2) / 2; }
    const slots = [];
    let si = 0;
    for (const t of times) {
      const i = suppT.indexOf(t);
      if (i >= 0 && per[i]) slots.push([t, 'supp', per[i]]);
      if (route !== 'ng' && ['08:00', '14:00', '20:00'].includes(t)) slots.push([t, 'soup', SOUPS[si++ % SOUPS.length]]);
    }
    return { route, d, prod, gap, s, n, slots, over: !!(s && s.n > 6) };
  }
  function composeLiquid(sm, o, lang, dateStr, a) {
    const T = TX[lang === 'ar' ? 'ar' : 'en'], ar = lang === 'ar', q = liquid(sm, o, a);
    let s = `${T.title}${dateStr ? ' · ' + dateStr : ''}\nNPO · ${q.route === 'ng' ? T.ng : q.route === 'oral' ? T.oralLiq : q.route === 'none' ? T.nothing : T.routeQ}\n`;
    if (q.route === 'none') return s + `\n${T.nothingPlan}\n\n${T.foot}`;
    if (o.total) s += `${T.tgt} ${fmt(o.total)} kcal · ${o.protein ? fmt(o.protein) : '—'} ${ar ? 'غم بروتين' : 'g protein'}${q.gap !== null ? ` | ${T.gap} ${fmt(q.gap)} kcal` : ''}\n`;
    s += `\n${T.liqPlan}${q.prod ? ` (${ar ? q.prod.ar : q.prod.name})` : ''}:\n`;
    for (const [time, kind, x] of q.slots) {
      if (kind === 'supp') s += `${time}  ${suppLine(q.prod, x, lang)}${q.route === 'ng' ? ` ${T.viaNg}` : ''}\n`;
      else s += `${time}  ${ar ? x.ar : x.en} ${T.soupNote}\n`;
    }
    if (q.prod && !q.s) s += `${ar ? q.prod.ar : q.prod.name}: ${T.noGap}\n`;
    if (q.n) s += `${T.total}: ${half(q.n)} ${q.n > 1 ? T.servings : T.serving}/${ar ? 'يوم' : 'day'}\n`;
    if (q.over) s += T.over6 + '\n';
    if (q.route === 'ng' && q.d.dm) s += (ar ? 'سكري على أنبوب: الإرشادات (ESPEN 2017) تفضّل تركيبة خاصة بالسكري؛ إعطاء جلوسيرنا بالأنبوب يقرره الاختصاصي (ملف جلوسيرنا ما يذكره).' : 'Diabetes on tube feeding: guidelines (ESPEN 2017) favour a diabetes-specific formula; giving Glucerna by tube is the specialist\'s decision (the Glucerna material does not cover it).') + '\n';
    const tp = q.route === 'ng'
      ? (ar ? ['رأس المريض مرفوع 30–45 درجة وقت الإعطاء وبعده بنص ساعة', 'غسل الأنبوب بالماي قبل وبعد كل إعطاء حسب بروتوكول المستشفى', 'الحصة المحضّرة تُستخدم خلال 24 ساعة بالثلاجة'] : ['head raised 30–45° during and 30 min after feeds', 'flush the tube with water before and after each feed per hospital protocol', 'use a prepared serving within 24 hours, refrigerated'])
      : (ar ? ['الشوربة ناعمة ومصفاة إذا البلع صعب', 'رشفات صغيرة وببطء', 'سوائل كافية خلال اليوم إلا إذا الطبيب حدد كمية'] : ['smooth, strained soup if swallowing is difficult', 'small sips, slowly', 'enough fluids through the day unless the physician set a limit']);
    if (q.d.dm) tp.push(ar ? 'بدون سكر بالشوربة أو العصير' : 'no sugar in soups or juice');
    s += `\n${T.tips}: ${tp.join(ar ? '؛ ' : '; ')}.`;
    return s + `\n\n${T.foot}`;
  }

  // --- Weight management: the note follows the weight plan ---
  function weightCtx(a, o) {
    const M = root.Mods || (typeof require !== 'undefined' ? (() => { try { return require('./modules.js'); } catch (e) { return null; } })() : null);
    const m = a.mods && a.mods.weight;
    if (!M || !m || !m.on || !m.goal) return null;
    return { m, r: M.weight(m, a, o, { findings: (a.smart && a.smart.f) || [], products: PRODUCTS }), S: M.SCHEMA.weight };
  }
  function composeWeight(sm, o, lang, dateStr, a, w) {
    const T = TX[lang === 'ar' ? 'ar' : 'en'], ar = lang === 'ar', { m, r, S } = w, c = r.cond;
    const MP = root.MealPlan || (typeof require !== 'undefined' ? require('./mealplan.js') : null);
    const opt = (k) => { const f = S.fields.find((x) => x.k === k), v = m[k]; if (!f || !v) return ''; const op = (f.opts || []).find((x) => x.id === v); return op ? (ar ? op.ar : op.en) : v; };
    const lab = (k) => { const f = S.fields.find((x) => x.k === k); return f ? (ar ? f.ar : f.en) : k; };
    let s = `${T.title}${dateStr ? ' · ' + dateStr : ''}\n${T.wm}: ${opt('goal')}${r.bmi !== null ? ` · BMI ${fmt(r.bmi, 1)}` : ''}${r.curW !== null ? ` · ${fmt(r.curW, 1)} kg` : ''}\n`;
    const info = [m.trend && `${lab('trend')}: ${opt('trend')}`, m.reason && `${ar ? 'السبب' : 'Reason'}: ${m.reason}`, m.life && `${lab('life')}: ${opt('life')}`, m.app && `${lab('app')}: ${opt('app')}`].filter(Boolean);
    if (info.length) s += info.join(' · ') + '\n';
    if (m.chronic || m.drugs) s += [m.chronic && `${lab('chronic')}: ${m.chronic}`, m.drugs && `${lab('drugs')}: ${m.drugs}`].filter(Boolean).join(' | ') + '\n';
    if (r.blocked) return s + `\n${ar ? r.flags.find((f) => f.lvl === 'alert').ar : r.flags.find((f) => f.lvl === 'alert').en}\n\n${T.foot}`;
    if (r.target !== null) s += `${T.tgt} ${fmt(r.target)} kcal · ${r.protein !== null ? fmt(r.protein) : '—'} ${ar ? 'غم بروتين' : 'g protein'} (${m.approved ? T.approved : T.proposed})\n`;
    else return s + `\n${T.wmNeed}\n\n${T.foot}`;
    if (r.prod && r.servings) s += `${T.supp}: ${ar ? r.prod.ar : r.prod.name} ${half(r.servings)} ${r.servings > 1 ? T.servings : T.serving}/${ar ? 'يوم' : 'day'}\n`;
    else if (c.ckd) s += `${T.supp}: ${T.ckdSupp}\n`;
    if (r.plan && MP) {
      const d0 = r.plan.days[0];
      s += `\n${T.day1}:\n`;
      for (const x of d0.slots) {
        if (!x.kind) continue;
        if (x.kind === 'supp') s += `${x.time}  ${x.rep ? (x.rep === 'meal' ? T.repMeal : T.repSnack) + ': ' : ''}${suppLine(r.prod, x.n, lang)}\n`;
        else if (x.partial) s += `${x.time}  ${T.partial}: ${suppLine(r.prod, x.supp.n, lang)} + ${MP.slotText(x, lang)}\n`;
        else s += `${x.time}  ${x.name ? (ar ? x.name.ar : x.name.en) + ': ' : ''}${MP.slotText(x, lang)} (${fmt(x.kcal)} kcal)\n`;
      }
      s += `${T.dayTotal} ${fmt(d0.kcal)} kcal · ${fmt(d0.protein)} ${ar ? 'غم' : 'g'}\n${T.weekNote}\n`;
    }
    for (const x of dmLines(a, o, r.prod, lang)) s += x + '\n';
    const tp = [], av = [], add = (arr, en, x) => arr.push(ar ? x : en);
    if (m.goal === 'loss') {
      add(tp, 'start meals with the salad and eat slowly', 'يبدأ الوجبة بالسلطة ويأكل ببطء');
      add(tp, 'water instead of sweetened drinks', 'ماي بدل المشروبات المحلاة');
      if (m.app === 'snacks') add(tp, 'snacks are fruit or cucumber only', 'السناكز فاكهة أو خيار بس');
      if (m.app === 'more') add(tp, 'smaller plate, no second servings', 'صحن أصغر وبدون إعادة');
      if (m.life === 'sed') add(tp, 'walk 20–30 min most days if the physician allows', 'مشي 20–30 دقيقة أغلب الأيام إذا الطبيب يسمح');
      add(av, 'fried food, sweets, soft drinks and juice', 'المقالي والحلويات والمشروبات الغازية والعصير');
      add(av, 'eating late at night', 'الأكل المتأخر بالليل');
    } else if (m.goal === 'gain') {
      add(tp, 'small frequent meals; do not skip any', 'وجبات صغيرة متكررة وما يترك ولا وحدة');
      add(tp, 'drinks after the meal, not before', 'الشرب بعد الأكل مو قبله');
      add(tp, 'a spoon of olive oil on food and salad', 'ملعقة زيت زيتون على الأكل والسلطة');
      add(av, 'skipping meals', 'ترك الوجبات'); add(av, '"diet" or low-calorie products', 'منتجات "الدايت" أو قليلة السعرات');
    } else {
      add(tp, 'same meal times every day', 'نفس أوقات الوجبات كل يوم');
      if (m.app === 'snacks') add(tp, 'snacks are fruit or a few nuts', 'السناكز فاكهة أو شوية مكسرات');
      add(av, 'sweets and soft drinks most days', 'الحلويات والمشروبات الغازية أغلب الأيام');
    }
    if (c.dm) add(av, 'sugar, sweets, dates and juice', 'السكر والحلويات والتمر والعصير');
    if (c.dm) add(av, 'large portions of white rice, white bread or boiled potato (high GI)', 'كميات كبيرة من التمن الأبيض والخبز الأبيض والبطاطا المسلوقة (مؤشر جلايسيمي عالي)');
    if (c.htn) add(av, 'extra salt, pickles and canned food', 'الملح الزايد والطرشي والمعلبات');
    if (c.heart) add(av, 'ghee, butter, cream and fried food', 'الدهن الحر والزبدة والقشطة والمقالي');
    if (c.gout) add(av, 'organ meats and a lot of red meat', 'المعلاك والكبدة واللحم الأحمر الكثير');
    if (c.insulin || c.su) add(tp, 'do not skip meals (risk of low glucose)', 'لا يترك وجبة (خطر هبوط السكر)');
    add(tp, 'weigh weekly on the same scale', 'وزن أسبوعي على نفس الميزان');
    s += `\n${T.tips}: ${tp.slice(0, 5).join(ar ? '؛ ' : '; ')}.`;
    if (av.length) s += `\n${T.avoid}: ${av.join(ar ? '؛ ' : '; ')}.`;
    return s + `\n\n${T.foot}`;
  }

  function compose(sm, o, lang, dateStr, a = {}) {
    if (a.npo) return composeLiquid(sm || {}, o, lang, dateStr, a);
    const w = weightCtx(a, o);
    if (w) return composeWeight(sm || {}, o, lang, dateStr, a, w);
    return composeGeneral(sm, o, lang, dateStr, a);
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

  const api = { setProducts, FINDINGS, context, suggest, compose, plan, liquid, weightCtx, disease, autoProduct, proteinCombo, suppLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Smart = api;
})(typeof self !== 'undefined' ? self : this);
