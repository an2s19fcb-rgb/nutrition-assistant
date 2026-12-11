/* Calculation engine: exact formulas of the Abbott "Calculation of Caloric / Protein Requirements" sheet.
   Pure functions, no DOM. Used by the app and by tests. */
(function (root) {
  'use strict';
  const BEE_KCAL_PER_KG = 25; // sheet: "rule of thumb i.e. 25 kcal/kg body weight"

  const ACTIVITY = [
    { id: 'bed', factor: 1.2 },      // Confined to bed
    { id: 'out', factor: 1.3 }       // Out of bed
  ];

  // Injury factors exactly as printed on the sheet, plus "None = 1.0" (added on request).
  const INJURY = [
    { id: 'none', group: 'none', factor: 1.0 },
    { id: 'inf_mild', group: 'infection', factor: 1.2 },
    { id: 'inf_moderate', group: 'infection', factor: 1.5 },
    { id: 'inf_severe', group: 'infection', factor: 1.8 },
    { id: 'tr_skeletal', group: 'trauma', factor: 1.35 },
    { id: 'tr_blunt', group: 'trauma', factor: 1.35 },
    { id: 'tr_head', group: 'trauma', factor: 1.6 },
    { id: 'su_minor', group: 'surgery', factor: 1.1 },
    { id: 'su_major', group: 'surgery', factor: 1.2 },
    { id: 'bu_40', group: 'burns', factor: 1.5 },
    { id: 'bu_100', group: 'burns', factor: 2.1 }
  ];

  // Protein g/kg by stress level, as printed on the sheet.
  const PROTEIN = [
    { id: 'normal', min: 0.8, max: 0.8 },
    { id: 'mild', min: 0.8, max: 1.0 },
    { id: 'moderate', min: 1.0, max: 1.5 },
    { id: 'severe', min: 1.5, max: 2.0 }
  ];

  const LIMITS = { age: [0, 120], height: [40, 250], weight: [1, 350], intake: [0, 10000] };

  const r = (x, d) => { const p = Math.pow(10, d); return Math.round((x + Number.EPSILON) * p) / p; };
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  const byId = (list, id) => list.find((x) => x.id === id) || null;


  // Food table exactly as printed on the Abbott sheet. kcal and protein per 100 g, or per piece where the sheet gives a serving.
  // hbv = protein marked "*High Biological Value Protein" on the sheet.
  const FOOD_GROUPS = ['grains', 'fruit', 'veg', 'meat', 'fat', 'misc'];
  const FOODS = [
    ['bread_wheat', 'grains', 'Bread Wheat', 'خبز حنطة', 254, 12], ['barley_bread', 'grains', 'Barley Bread', 'خبز شعير', 274, 11],
    ['rice_oil', 'grains', 'Rice, cooked with oil', 'رز مطبوخ بالزيت', 151, 2.6], ['popcorn', 'grains', 'Popcorn (oil popped)', 'شامية (بالزيت)', 500, 9],
    ['barley', 'grains', 'Barley', 'شعير', 336, 11.5], ['corn', 'grains', 'Corn', 'ذرة', 342, 11.1], ['foul', 'grains', 'Foul', 'فول', 72, 5.2], ['pasta', 'grains', 'Pasta', 'معكرونة', 109, 3.6],
    ['apple', 'fruit', 'Apple', 'تفاح', 52, 0.3], ['banana', 'fruit', 'Banana', 'موز', 89, 1.1], ['dates', 'fruit', 'Dates', 'تمر', 277, 1.8], ['figs', 'fruit', 'Figs', 'تين', 74, 0.8],
    ['grapes', 'fruit', 'Grapes', 'عنب', 69, 0.7], ['orange', 'fruit', 'Orange', 'برتقال', 47, 0.9], ['peach', 'fruit', 'Peach', 'خوخ', 42, 0.9], ['watermelon', 'fruit', 'Watermelon', 'رقي', 30, 0.6],
    ['strawberries', 'fruit', 'Strawberries', 'شليك', 32, 0.7], ['raisins', 'fruit', 'Raisins', 'كشمش', 299, 3.5],
    ['koussa', 'veg', 'Koussa', 'شجر (كوسا)', 51, 1.3], ['eggplant', 'veg', 'Eggplant', 'باذنجان', 50, 1], ['okra', 'veg', 'Okra', 'باميا', 59, 2], ['mushroom', 'veg', 'Mushroom', 'فطر', 12, 0.4],
    ['tomatoes', 'veg', 'Tomatoes', 'طماطة', 18, 0.9], ['cucumbers', 'veg', 'Cucumbers', 'خيار', 15, 0.7], ['potato', 'veg', 'Potato', 'بطاطا', 86, 1.7], ['carrots', 'veg', 'Carrots', 'جزر', 24, 0.6],
    ['fish', 'meat', 'Fish', 'سمك', 205, 23, 1], ['chicken_breast', 'meat', 'Chicken Breast', 'صدر دجاج', 149, 28, 1], ['chicken_thigh', 'meat', 'Chicken Thigh', 'فخذ دجاج', 175, 24, 1],
    ['lamb', 'meat', 'Lamb Meat', 'لحم غنم', 292, 24, 1], ['kabab', 'meat', 'Kabab', 'كباب', 210, 18, 1], ['eggs', 'meat', 'Eggs', 'بيض', 143, 13, 1],
    ['egg_1', 'meat', '1 Egg', 'بيضة واحدة', 72, 6.3, 1, 'egg'],
    ['olives', 'fat', 'Olives', 'زيتون', 145, 1], ['olive_oil', 'fat', 'Olive Oil', 'زيت زيتون', 884, 0], ['corn_oil', 'fat', 'Corn Oil', 'زيت ذرة', 900, 0],
    ['ghee', 'fat', 'Ghee', 'دهن حر (سمن)', 876, 0.3, 1], ['butter', 'fat', 'Butter', 'زبدة', 717, 0.9, 1], ['cream', 'fat', 'Cream (Koshta)', 'قشطة', 340, 2.8, 1],
    ['almonds', 'fat', 'Almonds', 'لوز', 601, 20], ['cashews', 'fat', 'Cashews', 'كاجو', 578, 15],
    ['chocolates', 'misc', 'Chocolates', 'شوكولاتة', 528, 4.5], ['jelly', 'misc', 'Jelly', 'جلي', 266, 0.2], ['mohallabiah', 'misc', 'Milk Pudding (mohallabiah)', 'محلبي', 130, 4.1],
    ['custard', 'misc', 'Custard', 'كسترد', 95, 5.1], ['kunafa', 'misc', 'Kunafa', 'كنافة', 329, 6.2], ['falafel', 'misc', 'Falafel Sandwich', 'لفة فلافل', 174, 6.4],
    ['falafel_1', 'misc', 'Falafel Sandwich (1 sandwich)', 'لفة فلافل (لفة واحدة)', 245, 9, 0, 'sandwich'], ['sugar', 'misc', 'Sugar', 'سكر', 387, 0]
  ].map(([id, group, en, ar, kcal, protein, hbv, piece]) => ({ id, group, en, ar, kcal, protein, hbv: !!hbv, piece: piece || null }));

  // items: [{ id, q }] where q is grams (per-100 g foods) or number of pieces (serving foods)
  function foodTotals(items) {
    let kcal = 0, protein = 0; const rows = [];
    for (const it of items || []) {
      const f = FOODS.find((x) => x.id === it.id); const q = num(it.q);
      if (!f || q === null || q < 0) continue;
      const m = f.piece ? q : q / 100;
      const row = { id: f.id, q, kcal: r(f.kcal * m, 2), protein: r(f.protein * m, 2) };
      rows.push(row); kcal += row.kcal; protein += row.protein;
    }
    return { rows, kcal: r(kcal, 2), protein: r(protein, 2) };
  }

  /* ---- Intake ESTIMATE (not from the sheet) ----
     Typical daily portion per food (grams, or pieces for serving items). These are working assumptions
     for a quick estimate, editable per patient; they are not nutritional values. */
  const PORTION = {
    bread_wheat: 100, barley_bread: 100, rice_oil: 200, popcorn: 25, barley: 50, corn: 100, foul: 150, pasta: 200,
    apple: 150, banana: 120, dates: 30, figs: 50, grapes: 100, orange: 150, peach: 100, watermelon: 250, strawberries: 100, raisins: 25,
    koussa: 100, eggplant: 100, okra: 100, mushroom: 50, tomatoes: 100, cucumbers: 100, potato: 150, carrots: 50,
    fish: 100, chicken_breast: 100, chicken_thigh: 100, lamb: 75, kabab: 100, eggs: 100, egg_1: 2,
    olives: 25, olive_oil: 10, corn_oil: 10, ghee: 10, butter: 10, cream: 25, almonds: 25, cashews: 25,
    chocolates: 25, jelly: 100, mohallabiah: 150, custard: 150, kunafa: 100, falafel: 150, falafel_1: 1, sugar: 10
  };
  // Appetite/illness multiplier by injury factor choice
  const INJ_APPETITE = { none: 1, inf_mild: 0.85, su_minor: 0.85, inf_moderate: 0.75, su_major: 0.75, tr_skeletal: 0.75, tr_blunt: 0.75,
    inf_severe: 0.6, tr_head: 0.6, bu_40: 0.65, bu_100: 0.55 };
  function intakeFactor(a) {
    const w = num(a.weight), age = num(a.age);
    const fw = w === null ? 1 : Math.min(1.2, Math.max(0.85, Math.sqrt(w / 70)));
    const fa = age === null ? 1 : age < 30 ? 1.05 : age < 60 ? 1 : age < 75 ? 0.9 : 0.8;
    const fs = a.gender === 'f' ? 0.9 : 1;
    const fact = a.activity === 'bed' ? 0.85 : 1;
    const fi = INJ_APPETITE[a.injury] ?? 1;
    return r(Math.min(1.3, Math.max(0.3, fw * fa * fs * fact * fi)), 3);
  }
  function estimateQty(foodId, a) {
    const f = FOODS.find((x) => x.id === foodId); if (!f) return null;
    const raw = PORTION[foodId] * intakeFactor(a);
    if (f.piece === 'egg') return Math.max(1, Math.round(raw));
    if (f.piece) return Math.max(0.5, Math.round(raw * 2) / 2);
    if (raw <= 30) return Math.max(5, Math.round(raw / 5) * 5);
    return Math.max(25, Math.round(raw / 25) * 25);
  }
  // Fill quantities for items not adjusted by hand. Returns a new array.
  function withEstimates(items, a) { return (items || []).map((it) => (it.manual ? it : { ...it, q: estimateQty(it.id, a) })); }

  function proteinSteps(level) {
    const p = byId(PROTEIN, level);
    if (!p) return [];
    const out = [];
    for (let f = p.min; f <= p.max + 1e-9; f += 0.1) out.push(r(f, 1));
    return out;
  }

  function bmiCategory(bmi, age) {
    if (bmi === null) return null;
    if (age !== null && age < 18) return 'pediatric'; // adult BMI categories are not applied to children
    if (bmi < 18.5) return 'under';
    if (bmi < 25) return 'normal';
    if (bmi < 30) return 'over';
    return 'obese';
  }

  /* a = { age, height, weight, activity, injury, proteinLevel, proteinFactor, npo, intakeKcal, intakeProtein } */
  // ESPEN oncology defaults (my reading of Arends 2017; the clinician can change both):
  // energy: 25 kcal/kg if bedridden, 30 kcal/kg if out of bed (or activity not set);
  // protein: 1.5 g/kg if the cancer affects nutrition (any effect selected), otherwise 1.2 g/kg.
  const ESPEN_KCAL = [25, 26, 27, 28, 29, 30], ESPEN_PROT = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5];
  function espen(m, a, weight) {
    const impact = (m.impact || []).filter((x) => x !== 'none');
    const kAuto = a.activity === 'bed' ? 25 : 30, pAuto = impact.length ? 1.5 : 1.2;
    const k = ESPEN_KCAL.includes(num(m.kcalkg)) ? num(m.kcalkg) : kAuto;
    const pk = ESPEN_PROT.includes(num(m.pkg)) ? num(m.pkg) : pAuto;
    return { kcalkg: k, pkg: pk, kAuto, pAuto, kManual: k !== kAuto || num(m.kcalkg) !== null, pManual: num(m.pkg) !== null, total: r(k * weight, 2), protein: r(pk * weight, 2), range: [r(25 * weight, 0), r(30 * weight, 0)], prange: [r(1.0 * weight, 1), r(1.5 * weight, 1)], impact: impact.length > 0 };
  }

  function compute(a) {
    const age = num(a.age), height = num(a.height), weight = num(a.weight);
    // Oral intake: food calculator when foods are selected, otherwise the approximate value. NPO = no oral intake.
    const foods = withEstimates(a.foods, a);
    const ft = foodTotals(foods);
    const hasFoods = !a.npo && ft.rows.length > 0;
    const oralK = a.npo ? 0 : hasFoods ? r(ft.kcal, 0) : num(a.intakeKcal); // food totals shown as whole kcal
    const oralP = a.npo ? 0 : hasFoods ? r(ft.protein, 1) : num(a.intakeProtein);
    const enK = num(a.enKcal), enP = num(a.enProtein), pnK = num(a.pnKcal), pnP = num(a.pnProtein);
    const intake = oralK === null ? null : r(oralK + (enK || 0) + (pnK || 0), 2);
    const intakeP = oralP === null ? null : r(oralP + (enP || 0) + (pnP || 0), 2);
    const missing = [], warnings = [];

    if (age === null) missing.push('age');
    if (!a.gender) missing.push('gender');
    if (height === null) missing.push('height');
    if (weight === null) missing.push('weight');
    if (!a.activity) missing.push('activity');
    if (!a.injury) missing.push('injury');
    if (!a.proteinLevel) missing.push('proteinLevel');
    else if (num(a.proteinFactor) === null) missing.push('proteinFactor');
    if (intake === null) missing.push('intake');

    const range = (k, v) => { if (v !== null && (v < LIMITS[k][0] || v > LIMITS[k][1])) warnings.push('range_' + k); };
    range('age', age); range('height', height); range('weight', weight); range('intake', intake);
    if (age !== null && age < 18) warnings.push('pediatric');

    const out = { missing, warnings, bmi: null, bmiCat: null, bee: null, af: null, inj: null, total: null,
      pf: null, protein: null, intake, intakeP, food: ft, hasFoods, estimated: hasFoods && foods.some((x) => !x.manual), foods, oralK, oralP, enK, enP, pnK, pnP, balance: null, balanceType: null, proteinBalance: null };

    if (height !== null && weight !== null && height > 0) {
      out.bmi = r(weight / Math.pow(height / 100, 2), 1);
      out.bmiCat = bmiCategory(out.bmi, age);
    }
    if (weight !== null) out.bee = r(BEE_KCAL_PER_KG * weight, 2);
    const act = byId(ACTIVITY, a.activity); if (act) out.af = act.factor;
    const inj = byId(INJURY, a.injury); if (inj) out.inj = inj.factor;
    if (out.bee !== null && out.af !== null && out.inj !== null) out.total = r(out.bee * out.af * out.inj, 2);

    const lvl = byId(PROTEIN, a.proteinLevel), pf = num(a.proteinFactor);
    if (lvl && pf !== null) {
      if (pf < lvl.min - 1e-9 || pf > lvl.max + 1e-9) warnings.push('protein_out_of_range');
      else out.pf = pf;
    }
    if (out.pf !== null && weight !== null) out.protein = r(out.pf * weight, 2);

    // Oncology patients only: replace the sheet requirement with the ESPEN cancer reference (Arends 2017):
    // energy 25-30 kcal/kg/day, protein 1.0-1.5 g/kg/day. The sheet result is kept for reference.
    out.basis = 'sheet'; out.sheetTotal = out.total; out.sheetProtein = out.protein; out.espen = null;
    const onc = a.mods && a.mods.oncology && a.mods.oncology.on ? a.mods.oncology : null;
    if (onc && weight !== null) out.espen = espen(onc, a, weight);
    if (out.espen) {
      out.basis = 'espen'; out.total = out.espen.total; out.protein = out.espen.protein; out.pf = out.espen.pkg;
      const i = warnings.indexOf('protein_out_of_range'); if (i >= 0) warnings.splice(i, 1);
      ['activity', 'injury', 'proteinLevel', 'proteinFactor'].forEach((k) => { const j = missing.indexOf(k); if (j >= 0) missing.splice(j, 1); });
    }

    // Sheet: Total Deficit/Surplus = Required - Intake. Positive = deficit.
    if (out.total !== null && intake !== null) {
      out.balance = r(out.total - intake, 2);
      out.balanceType = out.balance > 0 ? 'deficit' : out.balance < 0 ? 'surplus' : 'met';
    }
    if (out.protein !== null && intakeP !== null) out.proteinBalance = r(out.protein - intakeP, 2);
    return out;
  }

  const api = { ESPEN_KCAL, ESPEN_PROT, espen, PORTION, intakeFactor, estimateQty, withEstimates, FOODS, FOOD_GROUPS, foodTotals, BEE_KCAL_PER_KG, ACTIVITY, INJURY, PROTEIN, LIMITS, compute, proteinSteps, bmiCategory, round: r, num };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof self !== 'undefined' ? self : this);
