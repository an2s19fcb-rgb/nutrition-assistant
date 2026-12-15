/* Optional clinical modules: Diabetes, Oncology, Weight Management.
   Field schemas + interpretation. Pure functions; data lives in record.a.mods[module]. */
(function (root) {
  'use strict';
  const Calc = root.Calc || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const num = (v) => Calc.num(v), r = Calc.round;
  const o_ = (id, en, ar) => ({ id, en, ar });
  const range = (a, b, s) => { const x = []; for (let v = a; v <= b + 1e-9; v += s) x.push(r(v, 2)); return x; };

  const SCHEMA = {
    diabetes: {
      en: 'Diabetes assessment', ar: 'تقييم السكري',
      // All fields optional (often unknown at the bedside)
      fields: [
        { k: 'type', t: 'one', en: 'Diabetes type', ar: 'نوع السكري', opts: [o_('t1', 'Type 1', 'النوع الأول'), o_('t2', 'Type 2', 'النوع الثاني'), o_('gdm', 'Gestational', 'سكري الحمل'), o_('other', 'Other / not sure', 'أخرى / غير معروف')] },
        { k: 'dur', t: 'one', en: 'Diagnosed', ar: 'متى تشخّص', opts: [o_('new', 'Within the last year', 'خلال آخر سنة'), o_('long', 'More than a year ago', 'أكثر من سنة')] },
        { k: 'rx', t: 'one', en: 'Diabetes treatment', ar: 'علاج السكري', opts: [o_('none', 'No medicine', 'بدون علاج'), o_('tabs', 'Tablets', 'حبوب'), o_('insulin', 'Insulin', 'أنسولين')] },
        { k: 'glucose', t: 'num', en: 'Last glucose test', ar: 'آخر تحليل سكر', unit: { en: 'mg/dL', ar: 'mg/dL' } },
        { k: 'hba1c', t: 'num', en: 'HbA1c', ar: 'التراكمي HbA1c', unit: { en: '%', ar: '%' } },
        { k: 'diet', t: 'many', en: 'Usual eating routine', ar: 'روتين الأكل العام', opts: [o_('regular', 'Regular meals', 'وجبات منتظمة'), o_('skips', 'Skips meals', 'يترك وجبات'), o_('sweets', 'Frequent sweets', 'حلويات كثيرة'), o_('drinks', 'Sweetened drinks / juice', 'مشروبات محلاة / عصير'), o_('starch', 'Large bread / rice portions', 'كميات كبيرة خبز / تمن'), o_('late', 'Eats late at night', 'يأكل بوقت متأخر بالليل')] }
      ]
    },
    oncology: {
      en: 'Oncology assessment', ar: 'تقييم الأورام',
      fields: [
        { k: 'site', t: 'one', en: 'Cancer type', ar: 'نوع السرطان', opts: [o_('breast', 'Breast', 'الثدي'), o_('lung', 'Lung', 'الرئة'), o_('colorectal', 'Colorectal', 'القولون والمستقيم'), o_('upperGI', 'Stomach / oesophagus', 'المعدة / المريء'), o_('headneck', 'Head & neck', 'الرأس والرقبة'), o_('pancreas', 'Pancreas', 'البنكرياس'), o_('liver', 'Liver', 'الكبد'), o_('haem', 'Blood (leukaemia / lymphoma)', 'الدم (لوكيميا / لمفوما)'), o_('other', 'Other', 'أخرى')] },
        { k: 'stage', t: 'one', en: 'Stage', ar: 'المرحلة', opts: [o_('I', 'I', 'I'), o_('II', 'II', 'II'), o_('III', 'III', 'III'), o_('IV', 'IV', 'IV'), o_('unk', 'Unknown', 'غير معروفة')] },
        { k: 'treat', t: 'many', en: 'Treatment', ar: 'نوع العلاج', opts: [o_('chemo', 'Chemotherapy', 'كيمياوي'), o_('radio', 'Radiotherapy', 'إشعاعي'), o_('surgery', 'Surgery', 'جراحة'), o_('immuno', 'Immunotherapy', 'مناعي'), o_('hormonal', 'Hormonal', 'هرموني'), o_('palliative', 'Palliative', 'تلطيفي')] },
        { k: 'impact', t: 'many', en: 'Effect of the cancer on eating', ar: 'تأثير السرطان على التغذية', opts: [o_('none', 'No effect', 'لا يوجد تأثير'), o_('appetite', 'Poor appetite', 'ضعف الشهية'), o_('nausea', 'Nausea / vomiting', 'غثيان / تقيؤ'), o_('mouth', 'Mouth sores', 'تقرحات الفم'), o_('swallow', 'Difficulty swallowing', 'صعوبة البلع'), o_('taste', 'Taste / smell changes', 'تغيّر الطعم / الريحة'), o_('satiety', 'Early fullness', 'شبع مبكر'), o_('diarrhea', 'Diarrhoea', 'إسهال'), o_('constip', 'Constipation', 'إمساك'), o_('wloss', 'Weight loss', 'نقص وزن')] },
        { k: 'kcalkg', t: 'sel', en: 'ESPEN energy (blank = automatic)', ar: 'طاقة ESPEN (فارغ = تلقائي)', unit: { en: 'kcal/kg', ar: 'kcal/kg' }, opts: [25, 26, 27, 28, 29, 30] },
        { k: 'pkg', t: 'sel', en: 'ESPEN protein (blank = automatic)', ar: 'بروتين ESPEN (فارغ = تلقائي)', unit: { en: 'g/kg', ar: 'g/kg' }, opts: [1.0, 1.1, 1.2, 1.3, 1.4, 1.5] }
      ]
    },
    weight: {
      en: 'Weight management', ar: 'إدارة الوزن',
      fields: [
        { k: 'curW', t: 'auto', en: 'Current weight', ar: 'الوزن الحالي' },
        { k: 'goal', t: 'one', en: 'Plan', ar: 'الخطة', opts: [o_('loss', 'Weight loss', 'إنقاص الوزن'), o_('gain', 'Weight gain', 'زيادة الوزن'), o_('maintain', 'Maintain weight', 'تثبيت الوزن')] },
        { k: 'reason', t: 'text', en: 'Reason for the weight gain / loss (optional)', ar: 'سبب الزيادة أو النقصان (اختياري)' },
        { k: 'trend', t: 'one', en: 'Weight history', ar: 'تاريخ الوزن', opts: [o_('up', 'Increasing', 'في زيادة'), o_('down', 'Decreasing', 'في نزول')] },
        { k: 'life', t: 'one', en: 'Lifestyle', ar: 'اللايف ستايل', opts: [o_('sed', 'Inactive', 'خامل'), o_('mod', 'Moderate', 'متوسط'), o_('normal', 'Normal', 'عادي'), o_('high', 'Very active', 'كثير')] },
        { k: 'app', t: 'one', en: 'Appetite', ar: 'الشهية', opts: [o_('low', 'Low, limited', 'قليلة محدودة'), o_('normal', 'Normal, routine', 'عادية روتين'), o_('more', 'Eats more of everything', 'زيادة من كل شيء'), o_('snacks', 'Extra snacks only', 'زيادة في السناكز فقط')] },
        { k: 'chronic', t: 'text', en: 'Chronic diseases', ar: 'الأمراض المزمنة' },
        { k: 'drugs', t: 'text', en: 'Medications that affect weight', ar: 'علاجات مؤثرة' }
      ]
    }
  };
  const PAL = { sed: 1.2, light: 1.375, mod: 1.55, active: 1.725 };
  const SUGARY = ['sugar', 'jelly', 'dates', 'chocolates', 'kunafa', 'raisins', 'custard', 'mohallabiah'];
  const F = (lvl, en, ar) => ({ lvl, en, ar });

  // The app decides the pathway from the entered data (no judgement asked from the user).
  // w4: newly diagnosed type 2 without medicine = the population of Peng 2019 (Glucerna breakfast replacement + lifestyle, 4 weeks).
  // ow: type 2 with BMI >= 23 = the population of Chee 2017 (structured plan, 1-2 Glucerna/day, 150 min/week exercise, 6 months).
  function dmPath(d = {}, a = {}) {
    if (d.type !== 't2') return null;
    if (d.dur === 'new' && d.rx === 'none') return 'w4';
    const W = num(a.weight), H = num(a.height), bmi = W && H ? W / Math.pow(H / 100, 2) : null;
    return bmi !== null && bmi >= 23 ? 'ow' : null;
  }
  function diabetes(d = {}, a = {}) {
    const out = [], h = num(d.hba1c), g = num(d.glucose ?? d.rbg ?? d.fbg);
    if (h !== null) {
      if (h >= 9) out.push(F('alert', `HbA1c ${h}% is very high (≥ 9%): poor long-term control; inform the physician.`, `التراكمي ${h}% مرتفع جداً (≥ 9%): سيطرة ضعيفة على المدى البعيد؛ يُبلّغ الطبيب.`));
      else if (h >= 7) out.push(F('warn', `HbA1c ${h}% is above the common target of < 7% (ADA).`, `التراكمي ${h}% أعلى من الهدف الشائع < 7% (ADA).`));
      else out.push(F('info', `HbA1c ${h}% is within the common target (< 7%).`, `التراكمي ${h}% ضمن الهدف الشائع (< 7%).`));
    }
    if (g !== null) {
      if (g < 54) out.push(F('alert', `Glucose ${g} mg/dL: clinically significant hypoglycaemia (< 54). Treat per protocol and inform the physician now.`, `السكر ${g} mg/dL: هبوط سكر مهم سريرياً (< 54). يُعالج حسب البروتوكول ويُبلّغ الطبيب فوراً.`));
      else if (g < 70) out.push(F('alert', `Glucose ${g} mg/dL: hypoglycaemia (< 70).`, `السكر ${g} mg/dL: هبوط سكر (< 70).`));
      else if (g > 300) out.push(F('alert', `Glucose ${g} mg/dL: severe hyperglycaemia; inform the physician.`, `السكر ${g} mg/dL: ارتفاع شديد؛ يُبلّغ الطبيب.`));
      else if (g > 180) out.push(F('warn', `Glucose ${g} mg/dL is above the usual hospital target range of 140–180 mg/dL (ADA).`, `السكر ${g} mg/dL أعلى من مدى الهدف المعتاد بالمستشفى 140–180 mg/dL (ADA).`));
    }
    const sweet = (a.foods || []).filter((x) => SUGARY.includes(x.id)).map((x) => Calc.FOODS.find((f) => f.id === x.id));
    if (sweet.length) out.push(F('warn', `High-sugar items in today's intake: ${sweet.map((f) => f.en).join(', ')}.`, `أطعمة عالية السكر بمتناول اليوم: ${sweet.map((f) => f.ar).join('، ')}.`));
    if ((d.diet || []).includes('drinks')) out.push(F('warn', 'Sweetened drinks and juice raise glucose quickly; replace with water or unsweetened drinks.', 'المشروبات المحلاة والعصير ترفع السكر بسرعة؛ تُستبدل بالماء أو مشروبات بدون سكر.'));
    if ((d.diet || []).includes('skips')) out.push(F('warn', 'Skips meals: risk of low glucose if on insulin or sulfonylurea; regular meals with steady carbohydrate.', 'يترك وجبات: خطر هبوط السكر إذا على أنسولين أو سلفونيل يوريا؛ وجبات منتظمة بكمية نشويات ثابتة.'));
    if (d.rx === 'insulin') out.push(F('warn', 'On insulin: no skipped meals and steady carbohydrate at each meal (risk of low glucose); the physician adjusts the dose.', 'على أنسولين: بدون ترك وجبات وكمية نشويات ثابتة بكل وجبة (خطر هبوط السكر)؛ الطبيب يعدّل الجرعة.'));
    const pw = dmPath(d, a);
    if (pw === 'w4') out.push(F('info', '4-week Glucerna plan applies: newly diagnosed type 2 without medicine (Peng 2019). Aim: steadier glucose within the day; review readings with the physician after 4 weeks, HbA1c after 3 months.', 'تنطبق خطة 4 أسابيع بجلوسيرنا: سكري نوع ثاني مشخّص جديد وبدون علاج (Peng 2019). الهدف: سكر أثبت خلال اليوم؛ مراجعة القراءات ويا الطبيب بعد 4 أسابيع، والتراكمي بعد 3 أشهر.'));
    else if (pw === 'ow') out.push(F('info', 'Type 2 with BMI ≥ 23: structured plan with Glucerna replacing meals/snacks, 150 min/week walking if the physician allows, HbA1c review after 3 months (Chee 2017).', 'نوع ثاني مع BMI ≥ 23: خطة منظمة وجلوسيرنا بدل وجبة/سناك، مشي 150 دقيقة بالأسبوع إذا الطبيب يسمح، ومراجعة التراكمي بعد 3 أشهر (Chee 2017).'));
    return out;
  }

  // Oncology: requirement switches to the ESPEN reference (done in Calc.compute); this explains it.
  function oncology(m = {}, a = {}, o = {}) {
    const out = [], imp = (m.impact || []).filter((x) => x !== 'none'), e = o.espen;
    if (e) {
      const sh = o.sheetTotal, shp = o.sheetProtein;
      out.push(F('info', `Requirement for this oncology patient uses ESPEN (Arends 2017): ${e.kcalkg} kcal/kg = ${Math.round(e.total)} kcal/day and ${e.pkg} g/kg = ${r(e.protein, 1)} g protein/day${sh ? ` (sheet result ${Math.round(sh)} kcal${shp ? ', ' + r(shp, 1) + ' g' : ''} kept for reference only)` : ''}.`,
        `احتياج مريض الأورام محسوب حسب ESPEN (Arends 2017): ${e.kcalkg} سعرة/كغم = ${Math.round(e.total)} سعرة/يوم و ${e.pkg} غم/كغم = ${r(e.protein, 1)} غم بروتين/يوم${sh ? ` (نتيجة الشيت ${Math.round(sh)} سعرة${shp ? '، ' + r(shp, 1) + ' غم' : ''} للمقارنة فقط)` : ''}.`));
      out.push(F('info', `Why ${e.kcalkg} kcal/kg: ${num(m.kcalkg) !== null ? 'chosen by you' : a.activity === 'bed' ? 'bedridden, lower end of 25–30' : 'out of bed, upper end of 25–30'}. Why ${e.pkg} g/kg: ${num(m.pkg) !== null ? 'chosen by you' : imp.length ? 'cancer affects eating, upper end of 1.0–1.5' : 'no effect on eating recorded'}.`,
        `ليش ${e.kcalkg} سعرة/كغم: ${num(m.kcalkg) !== null ? 'اختيارك' : a.activity === 'bed' ? 'طريح الفراش، الحد الأدنى من 25–30' : 'خارج الفراش، الحد الأعلى من 25–30'}. ليش ${e.pkg} غم/كغم: ${num(m.pkg) !== null ? 'اختيارك' : imp.length ? 'السرطان مأثر على الأكل، الحد الأعلى من 1.0–1.5' : 'ما مسجّل تأثير على الأكل'}.`));
    }
    if (imp.length >= 2 || imp.includes('appetite')) out.push(F('warn', 'Nutrition impact symptoms: high risk of inadequate intake.', 'أعراض مؤثرة على التغذية: خطر عالي لقلة المتناول.'));
    if (imp.includes('swallow') || imp.includes('mouth')) out.push(F('warn', 'Swallowing difficulty or mouth sores: soft, moist textures; consider a swallowing assessment.', 'صعوبة بلع أو تقرحات فم: أكل طري ورطب؛ يُنظر بتقييم البلع.'));
    if (imp.includes('wloss')) out.push(F('warn', 'Weight loss with cancer: check for cachexia (Fearon 2011: > 5% in 6 months); flag for the specialist.', 'نقص وزن مع السرطان: يُفحص الدنف (Fearon 2011: > 5% خلال 6 أشهر)؛ يُبلّغ الأخصائي.'));
    return { flags: out, lossPct: null, impact: imp };
  }

  // Weight management: Mifflin-St Jeor x lifestyle, a goal-based adjustment, and a weekly meal plan from the sheet foods.
  // Lifestyle factors in the order Ayub listed them (inactive -> very active).
  const LIFE = { sed: 1.2, mod: 1.375, normal: 1.55, high: 1.725 };
  const ADJ = { loss: -500, gain: 500, maintain: 0 };      // ~0.5 kg per week either way (7,700 kcal per kg)
  const PF = { loss: 1.2, maintain: 1.0, gain: 1.5 };      // g protein per kg (reference weight)
  // Words recognised in the free-text chronic diseases and medications (Arabic and English)
  const KW = {
    dm: /سكر|diabet|\bdm\b|t2dm|انسولين|insulin|metformin|ميتفورمين|جلوكوفاج|glucophage|gliclazide|كلكلازايد|glibenclamide|جلبنكلامايد|daonil|داونيل/i,
    htn: /ضغط|hypertens|\bhtn\b/i,
    ckd: /كلى|كلية|كلوي|ckd|renal|kidney|غسيل|dialysis/i,
    dialysis: /غسيل|dialysis|ديلزة/i,
    heart: /قلب|heart|cardiac|ذبحة|جلطة|شرايين|كوليسترول|كولسترول|cholesterol|دهون الدم|lipid|ihd|cad\b/i,
    gout: /نقرس|gout|uric|يوريك/i,
    liver: /كبد|liver|cirrho|تشمع/i,
    thyroid: /غدة|درقية|درقي|thyroid|thyroxine|ثايروكسين|levothyrox|eltroxin|التروكسين/i,
    steroid: /كورتيزون|cortison|ستيرويد|steroid|prednis|بريدنيزولون|dexameth|ديكساميثازون|hydrocortison/i,
    insulin: /انسولين|insulin/i,
    su: /gliclazide|كلكلازايد|glibenclamide|جلبنكلامايد|glimepiride|اماريل|amaryl|daonil|داونيل/i,
    psych: /olanzapin|اولانزابين|risperid|ريسبريدون|quetiapin|كويتابين|clozapin|mirtazapin|ميرتازابين|amitriptylin|اميتريبتيلين|valpro|فالبروات|depakin|ديباكين|lithium|ليثيوم/i
  };
  function conditions(m = {}, a = {}) {
    const txt = `${m.chronic || ''} ${m.drugs || ''}`, drugs = m.drugs || '', M = a.mods || {};
    const c = {}; for (const k of ['dm', 'htn', 'ckd', 'dialysis', 'heart', 'gout', 'liver', 'thyroid']) c[k] = KW[k].test(txt);
    if (M.diabetes && M.diabetes.on) { c.dm = true; if (M.diabetes.rx === 'insulin') c.insulinMod = true; }
    c.onc = !!(M.oncology && M.oncology.on);
    for (const k of ['steroid', 'insulin', 'su', 'psych']) c[k] = KW[k].test(drugs);
    if (c.insulinMod) { c.insulin = true; delete c.insulinMod; }
    return c;
  }
  function suggestGoal(bmi, trend) {
    if (bmi === null || bmi === undefined) return null;
    if (bmi < 18.5) return 'gain';
    if (bmi >= 25) return 'loss';
    return trend === 'down' && bmi < 20 ? 'gain' : 'maintain';
  }
  function autoProduct(c) { return c.onc ? 'prosure' : c.dm ? 'glucerna' : 'ensure'; }
  function servingsAuto(goal, c, app) {
    if (c.ckd) return 0; // standard supplements may not suit kidney disease: the specialist chooses
    if (c.onc) return 2; // Abbott recommendation for ProSure
    let n = goal === 'gain' ? 2 : 1;
    if (app === 'low') n += 1;
    return Math.min(3, n);
  }

  function weight(m = {}, a = {}, o = {}, ctx = {}) {
    const W = num(a.weight), H = num(a.height), A = num(a.age), male = a.gender === 'm';
    const c = conditions(m, a), goal = m.goal || null;
    const res = { flags: [], curW: W, bmi: o.bmi ?? null, cond: c, goal, suggest: suggestGoal(o.bmi, m.trend), bmr: null, eer: null, pal: LIFE[m.life] || null, adj: null, target: null, pf: null, refW: null, protein: null, blocked: false, prod: null, servings: 0, plan: null };
    const add = (lvl, en, ar) => res.flags.push(F(lvl, en, ar));
    if (W === null) add('info', 'Enter the weight in the basic assessment first.', 'أدخل الوزن بالتقييم الأساسي أولاً.');
    // Energy: Mifflin-St Jeor (1990) x lifestyle factor
    if (W !== null && H !== null && A !== null && a.gender) res.bmr = r(10 * W + 6.25 * H - 5 * A + (male ? 5 : -161), 1);
    else if (W !== null) add('info', 'Energy needs weight, height, age and gender from the basic assessment.', 'حساب الطاقة يحتاج الوزن والطول والعمر والجنس من التقييم الأساسي.');
    if (res.bmr !== null && res.pal) res.eer = r(res.bmr * res.pal, 0);
    else if (res.bmr !== null) add('info', 'Choose the lifestyle to calculate energy.', 'اختار اللايف ستايل حتى تنحسب الطاقة.');

    // Safety: conditions where weight loss must not be proposed automatically
    const why = [];
    if (A !== null && A < 18) why.push(['age under 18', 'العمر أقل من 18']);
    if (o.bmi !== null && o.bmi !== undefined && o.bmi < 18.5) why.push(['BMI below 18.5', 'BMI أقل من 18.5']);
    if (ctx.findings && (ctx.findings.includes('weight_loss') || ctx.findings.includes('poor_intake'))) why.push(['unintentional weight loss or poor intake noted', 'تسجيل نقص وزن غير مقصود أو ضعف متناول']);
    if (ctx.oncologyRisk || c.onc) why.push(['cancer-related nutritional risk', 'خطر تغذوي مرتبط بالسرطان']);
    if (o.total && o.intake !== null && o.intake !== undefined && o.intake / o.total < 0.5) why.push(['intake below 50% of requirement', 'المتناول أقل من 50% من الاحتياج']);
    if (goal === 'loss' && why.length) {
      if (!m.override) { res.blocked = true; add('alert', `Weight loss is not proposed: ${why.map((x) => x[0]).join('; ')}. A clinician override with a reason is required.`, `لا يُقترح إنقاص الوزن: ${why.map((x) => x[1]).join('؛ ')}. يلزم تجاوز من الطبيب مع ذكر السبب.`); }
      else add('warn', `Clinician override: ${m.overrideWhy || '(no reason entered)'}`, `تجاوز من الطبيب: ${m.overrideWhy || '(بدون سبب)'}`);
    }
    if (A !== null && A < 18) add('alert', 'Under 18: adult BMI categories and these plans do not apply; paediatric review.', 'أقل من 18 سنة: تصنيفات BMI للبالغين وهذي الخطط ما تنطبق؛ مراجعة أطفال.');
    if (goal && res.suggest && goal !== res.suggest) add('warn', `BMI ${o.bmi} suggests "${res.suggest === 'loss' ? 'weight loss' : res.suggest === 'gain' ? 'weight gain' : 'maintain weight'}"; confirm the chosen plan with the specialist.`, `BMI ${o.bmi} يقترح "${res.suggest === 'loss' ? 'إنقاص الوزن' : res.suggest === 'gain' ? 'زيادة الوزن' : 'تثبيت الوزن'}"؛ تأكد من الخطة المختارة ويا الأخصائي.`);
    if (m.trend === 'down' && goal === 'loss') add('warn', 'Weight is already decreasing: confirm the loss is intended and record the reason.', 'الوزن أصلاً بنزول: تأكد إن النزول مقصود وسجّل السبب.');
    if (m.trend === 'down' && !m.reason) add('info', 'Weight decreasing without a recorded reason: unintentional loss needs medical review.', 'الوزن بنزول بدون سبب مسجّل: النزول غير المقصود يحتاج مراجعة طبية.');

    // Target energy and protein
    if (goal && res.eer !== null && !res.blocked) {
      res.adj = ADJ[goal];
      let t = res.eer + res.adj; const floor = male ? 1500 : 1200;
      if (goal === 'loss' && t < floor) { add('warn', `Deficit limited: ${res.eer} − 500 is below ${floor} kcal/day, so the target is set to ${floor}.`, `العجز محدود: ${res.eer} − 500 أقل من ${floor} سعرة/يوم، فالهدف صار ${floor}.`); t = floor; res.adj = floor - res.eer; }
      res.target = num(m.adjKcal) !== null ? num(m.adjKcal) : r(t, 0);
      if (goal === 'loss' && res.target < floor) add('warn', `Energy target ${res.target} kcal is below ${floor} kcal/day; needs close supervision.`, `هدف الطاقة ${res.target} سعرة أقل من ${floor} سعرة/يوم؛ يحتاج متابعة دقيقة.`);
    }
    if (goal && W !== null) {
      res.refW = o.bmi >= 30 && H ? r(25 * Math.pow(H / 100, 2), 1) : W;
      res.pf = num(m.pf) !== null ? num(m.pf) : PF[goal];
      if (c.ckd && !c.dialysis && num(m.pf) === null && res.pf > 0.8) { res.pf = 0.8; }
      res.protein = r(res.pf * res.refW, 1);
    }
    // Disease notes
    if (c.ckd) add('alert', c.dialysis ? 'Dialysis: protein, potassium, phosphate and fluid targets are set by the nephrology team; plan needs their review.' : 'Kidney disease: protein limited to 0.8 g/kg (KDIGO) until the specialist decides; standard supplements may not suit, so none are added automatically.', c.dialysis ? 'غسيل كلى: البروتين والبوتاسيوم والفسفور والسوائل يحددها فريق الكلى؛ الخطة تحتاج مراجعتهم.' : 'مرض كلى: البروتين محدود 0.8 غم/كغم (KDIGO) لحين قرار الأخصائي؛ المكملات العادية ممكن ما تناسب فما تنضاف تلقائياً.');
    if (c.dm) add('info', 'Diabetes: barley bread, limited rice/pasta portions, no sweets or sugary fruit in the plan; Glucerna is the default supplement.', 'السكري: خبز شعير، كمية تمن/معكرونة محدودة، بدون حلويات أو فواكه عالية السكر بالخطة؛ المكمل الافتراضي جلوسيرنا.');
    if (c.htn) add('info', 'High blood pressure: olives removed from the plan; low salt, no pickles or salty cheese.', 'الضغط: انشال الزيتون من الخطة؛ ملح قليل، بدون طرشي أو جبن مالح.');
    if (c.heart) add('info', 'Heart / cholesterol: lamb and kabab replaced with chicken; no ghee, butter or cream.', 'القلب / الكوليسترول: اللحم والكباب تبدّل بدجاج؛ بدون دهن حر أو زبدة أو قشطة.');
    if (c.gout) add('info', 'Gout: red meat replaced with chicken; no organ meats.', 'النقرس: اللحم الأحمر تبدّل بدجاج؛ بدون معلاك أو كبدة.');
    if (c.liver) add('warn', 'Liver disease: energy and protein targets need the specialist\'s review.', 'مرض كبد: أهداف الطاقة والبروتين تحتاج مراجعة الأخصائي.');
    if (c.thyroid) add('info', 'Thyroid disease can change weight; check that it is controlled before judging progress.', 'أمراض الغدة ممكن تغيّر الوزن؛ يُتأكد إنها مسيطر عليها قبل تقييم التقدم.');
    if (c.steroid) add('warn', 'Steroids can raise appetite, weight and blood glucose.', 'الكورتيزون ممكن يزيد الشهية والوزن والسكر.');
    if (c.insulin || c.su) add('warn', `${c.insulin ? 'Insulin' : 'Sulfonylurea'}: risk of low glucose if meals are skipped or calories cut; the physician adjusts doses, not the plan.`, `${c.insulin ? 'الأنسولين' : 'السلفونيل يوريا'}: خطر هبوط سكر إذا تركوا وجبة أو قلّت السعرات؛ الطبيب يعدّل الجرعة مو الخطة.`);
    if (c.psych) add('warn', 'This medication can increase appetite and weight; do not stop it, discuss with the physician.', 'هذا العلاج ممكن يزيد الشهية والوزن؛ لا يوقف، يُناقش ويا الطبيب.');
    if (m.app === 'low' && goal === 'loss') add('warn', 'Low appetite with a weight-loss plan: check intake is not too low.', 'شهية قليلة ويا خطة إنقاص: يُتأكد إن المتناول مو قليل كلش.');

    // Supplement and weekly plan
    if (goal && !res.blocked) {
      const list = ctx.products || [], pid = m.prod && m.prod !== 'auto' ? m.prod : autoProduct(c);
      res.prodAuto = autoProduct(c);
      res.prod = list.find((p) => p.id === pid) || null;
      const manualN = m.suppN !== undefined && m.suppN !== '' && num(m.suppN) !== null;
      const Pd = root.Products || (typeof require !== 'undefined' ? require('./products.js') : null);
      res.glu = res.prod && res.prod.id === 'glucerna' && !manualN && !c.ckd && Pd ? Pd.glucernaMode(o.bmi) : null;
      res.servings = manualN ? num(m.suppN) : res.glu ? Pd.GLU_N[res.glu] : servingsAuto(goal, c, m.app);
      if (res.glu) add('info', { under: 'Glucerna (BMI < 18.5): 2 servings a day as a supplement, mid-morning and evening supper (Abbott).', normal: 'Glucerna (BMI 18.5–22.9): 1 serving a day as a partial breakfast replacement (Abbott).', over: 'Glucerna (BMI ≥ 23): 2 servings a day replacing breakfast and the afternoon snack (Abbott).' }[res.glu],
        { under: 'جلوسيرنا (BMI أقل من 18.5): حصتين باليوم كمكمل، الضحى والعشاء المتأخر (Abbott).', normal: 'جلوسيرنا (BMI 18.5–22.9): حصة وحدة باليوم بدل جزء من الفطور (Abbott).', over: 'جلوسيرنا (BMI 23 وأكثر): حصتين باليوم بدل الفطور وبدل سناك العصر (Abbott).' }[res.glu]);
      const val = (k) => (res.prod && res.prod.f && res.prod.f[k] && res.prod.f[k].v !== '' ? num(res.prod.f[k].v) : null);
      if (res.prod && res.servings && val('kcal') === null) add('warn', `${res.prod.name}: energy value missing in the product library, so it is not counted.`, `${res.prod.ar}: قيمة الطاقة ناقصة بمكتبة المنتجات، فما انحسبت.`);
      const MP = root.MealPlan || (typeof require !== 'undefined' ? require('./mealplan.js') : null);
      if (res.target !== null && MP) res.plan = MP.week({ goal, kcal: res.target, protein: res.protein, cond: c, appetite: m.app, prod: res.prod && res.servings ? { id: res.prod.id, kcal: val('kcal'), protein: val('protein') } : null, servings: res.prod ? res.servings : 0, glu: res.glu });
    }
    if (res.target !== null && !m.approved) add('info', 'Calorie and protein targets and the meal plan are proposed until a clinician approves them.', 'أهداف السعرات والبروتين والخطة الغذائية مقترحة لحين موافقة الطبيب.');
    // progress log
    const log = (m.log || []).filter((x) => x && x.date && num(x.w) !== null).sort((x, y) => (x.date < y.date ? -1 : 1));
    res.log = log;
    if (log.length) {
      const first = num(log[0].w), last = num(log[log.length - 1].w);
      res.first = first; res.last = last; res.change = r(last - first, 1);
      if (H) { res.firstBmi = r(first / Math.pow(H / 100, 2), 1); res.lastBmi = r(last / Math.pow(H / 100, 2), 1); }
    }
    return res;
  }
  const api = { SCHEMA, PAL, LIFE, ADJ, PF, KW, dmPath, conditions, suggestGoal, autoProduct, servingsAuto, diabetes, oncology, weight };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Mods = api;
})(typeof self !== 'undefined' ? self : this);
