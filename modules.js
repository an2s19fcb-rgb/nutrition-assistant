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
        { k: 'goal', t: 'one', en: 'Goal', ar: 'الهدف', opts: [o_('loss', 'Weight loss', 'إنقاص الوزن'), o_('gain', 'Weight gain', 'زيادة الوزن'), o_('maintain', 'Maintain weight', 'المحافظة على الوزن')] },
        { k: 'usualW', t: 'sel', en: 'Usual weight', ar: 'الوزن المعتاد', unit: { en: 'kg', ar: 'kg' }, opts: range(30, 200, 5) },
        { k: 'prevW', t: 'sel', en: 'Previous weight', ar: 'الوزن السابق', unit: { en: 'kg', ar: 'kg' }, opts: range(30, 200, 5) },
        { k: 'prevDate', t: 'date', en: 'Previous weight date', ar: 'تاريخ الوزن السابق' },
        { k: 'targetW', t: 'sel', en: 'Target weight', ar: 'الوزن المستهدف', unit: { en: 'kg', ar: 'kg' }, opts: range(30, 200, 5) },
        { k: 'weeks', t: 'sel', en: 'Target duration', ar: 'المدة المستهدفة', unit: { en: 'weeks', ar: 'أسبوع' }, opts: [4, 8, 12, 16, 20, 24, 36, 52] },
        { k: 'pal', t: 'one', en: 'Physical activity level', ar: 'مستوى النشاط البدني', opts: [o_('sed', 'Sedentary ×1.2', 'خامل ×1.2'), o_('light', 'Light ×1.375', 'خفيف ×1.375'), o_('mod', 'Moderate ×1.55', 'متوسط ×1.55'), o_('active', 'Active ×1.725', 'نشيط ×1.725')] },
        { k: 'exercise', t: 'text', en: 'Exercise type and frequency', ar: 'نوع الرياضة وتكرارها' },
        { k: 'appetite', t: 'one', en: 'Appetite', ar: 'الشهية', opts: [o_('good', 'Good', 'جيدة'), o_('fair', 'Fair', 'متوسطة'), o_('poor', 'Poor', 'ضعيفة')] },
        { k: 'habits', t: 'text', en: 'Dietary habits', ar: 'العادات الغذائية' },
        { k: 'meds', t: 'many', en: 'Medications affecting weight', ar: 'أدوية تؤثر على الوزن', opts: [o_('steroids', 'Steroids', 'ستيرويدات'), o_('insulin', 'Insulin', 'أنسولين'), o_('antipsych', 'Antipsychotics', 'مضادات الذهان'), o_('antidep', 'Antidepressants', 'مضادات الاكتئاب'), o_('antiepi', 'Antiepileptics', 'مضادات الصرع'), o_('other', 'Other', 'أخرى')] },
        { k: 'edema', t: 'one', en: 'Oedema', ar: 'الوذمة', opts: [o_('none', 'None', 'لا يوجد'), o_('mild', 'Mild', 'خفيفة'), o_('moderate', 'Moderate', 'متوسطة'), o_('severe', 'Severe', 'شديدة')] },
        { k: 'ascites', t: 'one', en: 'Ascites', ar: 'الحبن (سوائل البطن)', opts: [o_('no', 'No', 'لا'), o_('yes', 'Yes', 'نعم')] },
        { k: 'pregnant', t: 'one', en: 'Pregnancy', ar: 'الحمل', female: true, opts: [o_('no', 'No', 'لا'), o_('yes', 'Yes', 'نعم')] },
        { k: 'attempts', t: 'text', en: 'Previous weight management attempts', ar: 'محاولات سابقة لإدارة الوزن' },
        { k: 'method', t: 'one', en: 'Energy estimation method', ar: 'طريقة حساب الطاقة', opts: [o_('mifflin', 'Mifflin-St Jeor × activity', 'Mifflin-St Jeor × النشاط'), o_('kcalkg', 'kcal per kg', 'سعرة لكل كغم'), o_('sheet', 'Abbott sheet result', 'نتيجة شيت Abbott')] },
        { k: 'kcalkg', t: 'sel', en: 'kcal per kg', ar: 'سعرة لكل كغم', unit: { en: 'kcal/kg', ar: 'kcal/kg' }, opts: range(20, 35, 1), when: (m) => m.method === 'kcalkg' },
        { k: 'pf', t: 'sel', en: 'Protein factor', ar: 'معامل البروتين', unit: { en: 'g/kg', ar: 'g/kg' }, opts: range(0.8, 2.0, 0.1) }
      ]
    }
  };
  const PAL = { sed: 1.2, light: 1.375, mod: 1.55, active: 1.725 };
  const SUGARY = ['sugar', 'jelly', 'dates', 'chocolates', 'kunafa', 'raisins', 'custard', 'mohallabiah'];
  const F = (lvl, en, ar) => ({ lvl, en, ar });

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

  // Weight management
  function weight(m = {}, a = {}, o = {}, ctx = {}) {
    const W = num(a.weight), H = num(a.height), A = num(a.age), male = a.gender === 'm';
    const T = num(m.targetW), wk = num(m.weeks), U = num(m.usualW), P = num(m.prevW);
    const res = { flags: [], bmi: o.bmi ?? null, targetBmi: null, chUsual: null, chPrev: null, eer: null, adj: null, target: null, protein: null, expected: null, rate: null, blocked: false, method: m.method || null };
    const add = (lvl, en, ar) => res.flags.push(F(lvl, en, ar));
    if (T !== null && H) res.targetBmi = r(T / Math.pow(H / 100, 2), 1);
    if (W !== null && U) res.chUsual = r(((W - U) / U) * 100, 1);
    if (W !== null && P) res.chPrev = r(((W - P) / P) * 100, 1);
    // energy estimate by the method the clinician picked
    if (m.method === 'mifflin') {
      if (W !== null && H !== null && A !== null && a.gender && PAL[m.pal]) res.eer = r((10 * W + 6.25 * H - 5 * A + (male ? 5 : -161)) * PAL[m.pal], 0);
      else add('info', 'Mifflin-St Jeor needs weight, height, age, gender and activity level.', 'معادلة Mifflin-St Jeor تحتاج الوزن والطول والعمر والجنس ومستوى النشاط.');
    } else if (m.method === 'kcalkg') { if (W !== null && num(m.kcalkg) !== null) res.eer = r(num(m.kcalkg) * W, 0); }
    else if (m.method === 'sheet') { if (o.total) res.eer = r(o.total, 0); }

    // safety: conditions where weight loss must not be proposed automatically
    const why = [];
    if (A !== null && A < 18) why.push(['age under 18', 'العمر أقل من 18']);
    if (m.pregnant === 'yes') why.push(['pregnancy', 'الحمل']);
    if (o.bmi !== null && o.bmi !== undefined && o.bmi < 18.5) why.push(['BMI below 18.5', 'BMI أقل من 18.5']);
    if (res.chUsual !== null && res.chUsual <= -5) why.push([`${Math.abs(res.chUsual)}% loss from usual weight`, `نقص ${Math.abs(res.chUsual)}% عن الوزن المعتاد`]);
    if (ctx.findings && (ctx.findings.includes('weight_loss') || ctx.findings.includes('poor_intake'))) why.push(['unintentional weight loss or poor intake noted', 'تسجيل نقص وزن غير مقصود أو ضعف متناول']);
    if (ctx.oncologyRisk) why.push(['cancer-related nutritional risk', 'خطر تغذوي مرتبط بالسرطان']);
    if (o.total && o.intake !== null && o.intake !== undefined && o.intake / o.total < 0.5) why.push(['intake below 50% of requirement', 'المتناول أقل من 50% من الاحتياج']);
    if (m.goal === 'loss' && why.length) {
      if (!m.override) { res.blocked = true; add('alert', `Weight loss is not proposed: ${why.map((x) => x[0]).join('; ')}. A clinician override with a reason is required.`, `لا يُقترح إنقاص الوزن: ${why.map((x) => x[1]).join('؛ ')}. يلزم تجاوز من الطبيب مع ذكر السبب.`); }
      else add('warn', `Clinician override: ${m.overrideWhy || '(no reason entered)'}`, `تجاوز من الطبيب: ${m.overrideWhy || '(بدون سبب)'}`);
    }
    if (A !== null && A < 18) add('alert', 'Under 18: adult BMI categories do not apply; use BMI-for-age (WHO growth reference) and paediatric review.', 'أقل من 18 سنة: تصنيفات BMI للبالغين لا تنطبق؛ يُستخدم BMI حسب العمر (مرجع WHO) ومراجعة أطفال.');
    if (m.pregnant === 'yes') add('alert', 'Pregnancy: weight goals and energy needs follow obstetric guidance; refer to the specialist.', 'الحمل: أهداف الوزن واحتياج الطاقة حسب توصيات التوليد؛ إحالة للأخصائي.');
    if (m.edema && m.edema !== 'none') add('warn', 'Oedema present: measured weight overestimates true (dry) weight; interpret BMI and weight change with caution.', 'وجود وذمة: الوزن المقاس أعلى من الوزن الحقيقي (الجاف)؛ يُفسّر BMI وتغيّر الوزن بحذر.');
    if (m.ascites === 'yes') add('warn', 'Ascites: fluid inflates body weight; use estimated dry weight for calculations if available.', 'الحبن: السوائل ترفع الوزن؛ يُستخدم الوزن الجاف التقديري بالحسابات إن توفّر.');

    if (m.goal && W !== null && res.eer !== null && !res.blocked) {
      if (m.goal === 'maintain') { res.adj = 0; }
      else if (T !== null && wk) {
        const d = T - W;
        if ((m.goal === 'loss' && d >= 0) || (m.goal === 'gain' && d <= 0)) add('warn', 'Target weight does not match the selected goal.', 'الوزن المستهدف ما يطابق الهدف المختار.');
        else {
          res.rate = r(d / wk, 2); res.adj = r((res.rate * 7700) / 7, 0);
          if (m.goal === 'loss' && res.rate < -1) add('warn', `Planned loss ${Math.abs(res.rate)} kg/week is faster than the usual 0.5–1 kg/week.`, `النقص المخطط ${Math.abs(res.rate)} كغم/أسبوع أسرع من المعتاد 0.5–1 كغم/أسبوع.`);
          if (m.goal === 'gain' && res.rate > 0.5) add('warn', `Planned gain ${res.rate} kg/week is fast; review feasibility.`, `الزيادة المخططة ${res.rate} كغم/أسبوع سريعة؛ تُراجع إمكانيتها.`);
        }
      }
      if (res.adj !== null) {
        res.target = num(m.adjKcal) !== null ? num(m.adjKcal) : r(res.eer + res.adj, 0);
        res.expected = wk ? r(((res.target - res.eer) * 7 * wk) / 7700, 1) : null;
        const floor = male ? 1500 : 1200;
        if (m.goal === 'loss' && res.target < floor) add('warn', `Energy target ${res.target} kcal is below ${floor} kcal/day; needs close supervision.`, `هدف الطاقة ${res.target} سعرة أقل من ${floor} سعرة/يوم؛ يحتاج متابعة دقيقة.`);
      }
    }
    if (res.targetBmi !== null && res.targetBmi < 18.5) add('warn', `Target BMI ${res.targetBmi} is below 18.5.`, `BMI المستهدف ${res.targetBmi} أقل من 18.5.`);
    const pf = num(m.pf);
    if (pf !== null && W !== null) res.protein = r(pf * W, 1);
    if (res.target !== null && !m.approved) add('info', 'Calorie and protein targets are proposed until a clinician approves them.', 'أهداف السعرات والبروتين مقترحة لحين موافقة الطبيب.');
    // progress
    const log = (m.log || []).filter((x) => x && x.date && num(x.w) !== null).sort((x, y) => (x.date < y.date ? -1 : 1));
    res.log = log;
    if (log.length) {
      const first = num(log[0].w), last = num(log[log.length - 1].w);
      res.first = first; res.last = last; res.change = r(last - first, 1);
      if (T !== null && first !== T) res.progress = Math.max(0, Math.min(100, Math.round(((first - last) / (first - T)) * 100)));
      if (H) { res.firstBmi = r(first / Math.pow(H / 100, 2), 1); res.lastBmi = r(last / Math.pow(H / 100, 2), 1); }
    }
    return res;
  }

  const api = { SCHEMA, PAL, diabetes, oncology, weight };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Mods = api;
})(typeof self !== 'undefined' ? self : this);
