/* Product library: Ensure, Glucerna, Prosure. Values entered only from material the user supplied (2026-12-10).
   Each value carries its source. Nothing is estimated; missing values stay empty. Users can edit every field. */
(function (root) {
  'use strict';
  // src: iq = Abbott Iraq material (slide / Iraq pack photo), label = pack label from another market, calc = derived from listed values, user = edited by the user
  const FIELDS = [
    ['pack', 'text', 'Pack', 'العبوة'], ['serving', 'text', 'Serving', 'الحصة'], ['scoops', 'num', 'Scoops per serving', 'عدد السكوبات لكل حصة'], ['water', 'num', 'Water per serving (ml)', 'الماي لكل حصة (مل)'], ['powder', 'num', 'Powder per serving (g)', 'البودرة لكل حصة (غم)'],
    ['kcal', 'num', 'Energy per serving (kcal)', 'الطاقة لكل حصة (سعرة)'], ['protein', 'num', 'Protein per serving (g)', 'البروتين لكل حصة (غم)'],
    ['carbs', 'num', 'Carbohydrate per serving (g)', 'النشويات لكل حصة (غم)'],
    ['fat', 'num', 'Fat per serving (g)', 'الدهون لكل حصة (غم)'], ['fibre', 'num', 'Dietary fibre per serving (g)', 'الألياف لكل حصة (غم)'],
    ['epa', 'num', 'EPA per serving (g)', 'EPA لكل حصة (غم)'], ['fos', 'num', 'FOS per serving (g)', 'FOS لكل حصة (غم)'], ['myo', 'num', 'Myo-inositol per serving (mg)', 'مايو-إينوسيتول لكل حصة (ملغم)'], ['gi', 'text', 'Glycaemic index', 'المؤشر الجلايسيمي'],
    ['daily', 'text', 'Recommended servings', 'الحصص الموصى بها'], ['features', 'text', 'Key features', 'المميزات'], ['vitmin', 'text', 'Vitamins and minerals', 'الفيتامينات والمعادن'],
    ['ingredients', 'text', 'Ingredients', 'المكونات'], ['admin', 'text', 'Preparation / administration', 'التحضير والإعطاء'], ['storage', 'text', 'Storage', 'الحفظ'],
    ['cautions', 'text', 'Cautions', 'تحذيرات'], ['evidence', 'text', 'Clinical evidence / references', 'الأدلة السريرية / المراجع'],
    ['price', 'num', 'Price per pack (IQD)', 'سعر العبوة (دينار)'], ['packG', 'num', 'Pack size (g)', 'وزن العبوة (غم)']
  ].map(([k, t, en, ar]) => ({ k, t, en, ar }));

  const v = (val, src) => ({ v: val, src });
  const DEFAULTS = [
    { id: 'ensure', name: 'Ensure Complete', ar: 'إنشور كومبليت', use: 'general', f: {
      pack: v('400 g powder, vanilla', 'iq'), packG: v(400, 'iq'), serving: v('6 scoops + 195 ml water = 230 ml', 'iq'), scoops: v(6, 'iq'), water: v(195, 'iq'),
      kcal: v(230, 'iq'), protein: v(8.6, 'iq'), fos: v(2.3, 'iq'),
      // Ensure Monograph FINAL.pdf p.25 dosage guide (Zwolle 230 kcal column) and p.19 fibre
      carbs: v(30.9, 'iq'), fat: v(7.5, 'iq'), fibre: v(2.3, 'iq'),
      powder: v(53.8, 'iq'),
      features: v('Complete and balanced nutrition; 32 vital nutrients; 12 immune nutrients; lactose free; gluten free', 'iq'),
      vitmin: v('Includes protein, vitamins A, E, C, D, B6, B12, selenium, zinc and iron (per Abbott slide footnote)', 'iq'),
      ingredients: v('Hydrolysed corn starch, maltodextrin, sucrose, milk protein concentrate, high oleic sunflower oil, soy protein isolate, FOS, soy oil, minerals, canola oil, flavouring, vitamins, antioxidants. Contains milk, soy.', 'label'),
      admin: v('6 scoops (53.8 g) in 195 ml cold water makes one 230 ml serving, 1 kcal/ml; a 400 g can gives about 7.5 servings. Can be taken by mouth or tube-fed, as a meal replacement or a supplement to meals (Ensure Monograph p.25).', 'iq'),
      storage: v('Unopened: room temperature. Opened: keep lid tightly closed, cool dry place, use within 3 weeks. Once mixed: cover, refrigerate, use within 24 hours.', 'label'),
      cautions: v('Not for people with galactosaemia. Not for children unless recommended by a healthcare professional. Not for parenteral use.', 'label')
    } },
    { id: 'glucerna', name: 'Glucerna', ar: 'جلوسيرنا', use: 'diabetes', f: {
      // Per-serving values: Abbott Glucerna Slide Kit for CMEs, "GLUCERNA / SERVING" table and formulation slide
      pack: v('400 g powder, vanilla', 'iq'), packG: v(400, 'iq'), serving: v('5 scoops + 200 ml water', 'iq'), scoops: v(5, 'iq'), water: v(200, 'iq'),
      kcal: v(228, 'iq'), protein: v(10.16, 'iq'), carbs: v(30.01, 'iq'), fat: v(8.7, 'iq'), fibre: v(3.9, 'iq'), myo: v(800.3, 'iq'), gi: v('Low GI', 'iq'),
      daily: v('By BMI: < 18.5 = 2 servings/day as a supplement (mid-morning + evening supper); 18.5–22.9 = 1 serving/day as a partial meal replacement (morning); > 23 = 2 servings/day as meal/snack replacement (breakfast + afternoon snack). Abbott slide, adapted from Mechanick 2012 (Curr Diab Rep 12:180–194).', 'iq'),
      features: v('4× more myo-inositol; advanced carbohydrate blend (sucromalt, isomaltulose, maltitol, fructose; sucrose free); dual fibre blend (oat fibre, Fibersol-2, FOS); healthy lipid blend (MUFA and PUFA); no artificial sweetener; low GI', 'iq'),
      vitmin: v('27 vitamins and minerals (per-serving table); 35 key nutrients (formulation slide). Enhanced vitamin D, calcium, zinc, iron, folic acid, vitamin E and vitamin B12', 'iq'),
      evidence: v('Peng 2019 (Br J Nutr): newly diagnosed, untreated type 2 diabetes; Glucerna replacing breakfast + lifestyle for 4 weeks lowered within-day glucose variability. Chee 2017 (BMJ Open DRC): overweight type 2, HbA1c 7–11%; 1200–1500 kcal plan + 1–2 Glucerna/day + 150 min/week exercise + counselling: HbA1c −1.1% at 6 months (whole programme). Devitt 2013: single serving, peak glucose 64% lower than Ensure. Myo-inositol studies (D\'anna 2015, Guo 2018, Pintaudi 2016) used myo-inositol alone, mostly in pregnancy: not Glucerna studies.', 'iq')
    } },
    { id: 'prosure', name: 'ProSure', ar: 'بروشور', use: 'oncology', f: {
      pack: v('380 g powder, vanilla', 'iq'), packG: v(380, 'iq'), kcal: v(302, 'iq'), protein: v(15.97, 'iq'), epa: v(1.06, 'iq'),
      daily: v('2 servings daily (Abbott recommendation from diagnosis)', 'iq'),
      features: v('Calorie dense; EPA to help down-regulate cancer-related inflammation; antioxidant vitamins C and E; scFOS fibre; MCT fat', 'iq'),
      serving: v('240 ml = 9 scoops (75 g) + 190 ml water', 'iq'), scoops: v(9, 'iq'), powder: v(75, 'iq'), water: v(190, 'iq'),
      admin: v('One 240 ml serving: 9 scoops (75 g powder) + 190 ml water; about 1.26 kcal/ml (Abbott ProSure slides, p.18). Mix 95 ml water + powder, then add 95 ml water (pack label).', 'iq'),
      storage: v('Opened: cool dry place, use within 2 weeks. Reconstituted: use within 24 hours.', 'label'),
      evidence: v('Fearon 2006; Wigmore 1996, 2000; Gogos 1998 (cited on pack). ProSure core claims 29-Oct-2013; ProSure S746 product monograph (cited on Abbott slide).', 'iq')
    } }
  ];
  const SRC = {
    iq: { en: 'Abbott Iraq material', ar: 'مواد Abbott العراق' },
    label: { en: 'Pack label from another market: confirm it matches the Iraq pack', ar: 'ملصق عبوة من سوق آخر: تأكد إنه يطابق عبوة العراق' },
    calc: { en: 'Derived from the listed values', ar: 'محسوب من القيم المذكورة' },
    user: { en: 'Entered by you', ar: 'أدخلته أنت' }
  };

  function merged(saved) {
    const out = JSON.parse(JSON.stringify(DEFAULTS));
    for (const p of out) {
      const s = saved && saved[p.id]; if (!s) continue;
      for (const k in s) { if (s[k] === null) delete p.f[k]; else p.f[k] = { v: s[k], src: 'user' }; }
    }
    return out;
  }
  const val = (p, k) => (p.f[k] && p.f[k].v !== '' && p.f[k].v !== undefined ? p.f[k].v : null);
  function derived(p) {
    const kcal = val(p, 'kcal'), prot = val(p, 'protein'), pow = val(p, 'powder'), packG = val(p, 'packG'), price = val(p, 'price');
    const d = { proteinPer100kcal: kcal && prot ? Calc.round((prot / kcal) * 100, 1) : null, servingsPerPack: null, costPerServing: null };
    if (pow && packG) d.servingsPerPack = Calc.round(packG / pow, 1);
    if (d.servingsPerPack && price) d.costPerServing = Math.round(price / d.servingsPerPack);
    return d;
  }
  // servings needed to cover a kcal gap (rounded to half servings)
  function servingsFor(p, kGap) {
    const kcal = val(p, 'kcal'); if (!kcal || !kGap || kGap <= 0) return null;
    const n = Math.max(0.5, Math.round((kGap / kcal) * 2) / 2);
    return { n, kcal: Math.round(n * kcal), protein: val(p, 'protein') ? Calc.round(n * val(p, 'protein'), 1) : null };
  }
  // How to prepare n servings, only from the library values (scoops / powder and water). missing lists what is not in the library.
  function prep(p, n, lang) {
    const ar = lang === 'ar', sc = val(p, 'scoops'), pw = val(p, 'powder'), w = val(p, 'water'), out = [], missing = [];
    const q = (x) => Math.round(x * n * 10) / 10;
    if (sc) out.push(`${q(sc)} ${ar ? 'سكوب' : 'scoops'}`); else if (pw) out.push(`${Math.round(pw * n)} ${ar ? 'غم بودرة' : 'g powder'}`); else missing.push('scoops');
    if (w) out.push(`${Math.round(w * n)} ${ar ? 'مل ماي' : 'ml water'}`); else missing.push('water');
    return { text: out.join(' + '), missing };
  }
  // Abbott Glucerna plan by BMI (slide adapted from the Diabetes-Specific Nutrition Algorithm, Mechanick 2012)
  function glucernaMode(bmi) {
    if (bmi === null || bmi === undefined) return null;
    return bmi < 18.5 ? 'under' : bmi < 23 ? 'normal' : 'over';
  }
  const GLU_N = { under: 2, normal: 1, over: 2 };
  const api = { FIELDS, DEFAULTS, SRC, merged, val, derived, servingsFor, prep, glucernaMode, GLU_N };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Products = api;
})(typeof self !== 'undefined' ? self : this);
