const assert = require('assert'); const path = require('path');
const dir = process.argv[2];
global.Calc = require(path.join(dir, 'calc.js')); const S = require(path.join(dir, 'smart.js'));
let n = 0; const t = (name, fn) => { fn(); n++; };
const base = { age: 60, gender: 'm', height: 170, weight: 70, activity: 'bed', injury: 'none', proteinLevel: 'normal', proteinFactor: 0.8, intakeKcal: 800, intakeProtein: 20 };
const P = require(path.join(dir, 'products.js')); S.setProducts(P.merged({}));
t('6 findings', () => assert.strictEqual(S.FINDINGS.length, 6));
t('gaps from the assessment', () => { const c = S.context(Calc.compute(base)); assert.strictEqual(c.kGap, 1300); assert.strictEqual(c.pGap, 36); });
t('protein combo uses sheet values', () => {
  const cb = S.proteinCombo(36); assert.deepStrictEqual(cb.map((x) => [x.f.id, x.q, x.p]), [['chicken_breast', 100, 28], ['egg_1', 2, 12.6]]);
  assert.deepStrictEqual(S.proteinCombo(0), []);
});
t('suggestions from patient data', () => {
  const o = Calc.compute({ ...base, injury: 'inf_severe' });
  const s = S.suggest({ ...base, injury: 'inf_severe' }, o, []).map;
  assert.deepStrictEqual(Object.keys(s).sort(), ['increased_req', 'low_appetite', 'low_protein', 'poor_intake', 'supplement']);
  const good = { ...base, intakeKcal: 2100, intakeProtein: 60 }; assert.deepStrictEqual(S.suggest(good, Calc.compute(good), []).map, {});
});
t('learns findings from similar previous records', () => {
  const good = { ...base, intakeKcal: 2000, intakeProtein: 60 };
  const hist = [1, 2, 3].map(() => ({ a: { ...good, smart: { f: ['weight_loss'] } } }));
  const r = S.suggest(good, Calc.compute(good), hist); assert.strictEqual(r.map.weight_loss, 'history'); assert.strictEqual(r.similarCount, 3);
  assert.deepStrictEqual(S.suggest(good, Calc.compute(good), hist.slice(0, 2)).map, {});
});
t('one concise plan: meals with supplement servings between them', () => {
  const a = { ...base, intakeKcal: 1600 }, o = Calc.compute(a); // gap 500 kcal -> Ensure 2 servings
  const en = S.compose({ f: ['poor_intake', 'low_protein'] }, o, 'en', '2026-12-11', a);
  assert.match(en, /Target 2,100 kcal · 56 g protein \| Gap 500 kcal · 36 g/);
  assert.match(en, /Daily plan \(Ensure Complete\):\n08:00  Small meal\n11:00  Ensure Complete 1 serving = 6 scoops \+ 195 ml water \(230 kcal, 8.6 g\)\n14:00  Small meal\n17:00  Ensure Complete 1 serving/);
  assert.match(en, /22:00  Snack/); assert.match(en, /Add protein: 100 g Fish \(23 g\)/); assert.match(en, /Avoid: skipping meals/);
  assert.ok(en.split('\n').length < 20, 'short'); assert.ok(!/undefined|NaN/.test(en));
  assert.strictEqual(S.compose({ f: [] }, o, 'en'), '');
  assert.match(S.compose({ f: ['poor_intake'] }, o, 'ar', '', a), /الخطة اليومية \(إنشور كومبليت\)/);
});
t('half servings, more than 3, product choice', () => {
  const a = { ...base, intakeKcal: 1990 }, o = Calc.compute(a); // gap 110 -> 0.5 serving
  assert.match(S.compose({ f: ['supplement'] }, o, 'en', '', a), /11:00  Ensure Complete ½ serving = 3 scoops \+ 98 ml water \(115 kcal/);
  const big = S.compose({ f: ['supplement'] }, Calc.compute(base), 'en', '', base); assert.match(big, /more than 3 servings/);
  assert.match(S.compose({ f: ['supplement'], prod: 'prosure' }, o, 'en', '', a), /ProSure ½ serving/);
});
t('diabetes patient: Glucerna, plate method, no sugar', () => {
  const a = { ...base, intakeKcal: 1650, mods: { diabetes: { on: true } } }, o = Calc.compute(a);
  const en = S.compose({ f: ['poor_intake'] }, o, 'en', '', a);
  assert.match(en, /Daily plan \(Glucerna\)/); assert.match(en, /½ plate vegetables/); assert.match(en, /sugar, sweets, juice/);
  assert.ok(!/dates, custard/.test(en));
  // Abbott Glucerna plan by BMI (base BMI 24.2 -> over)
  assert.match(en, /08:00  Breakfast replacement: Glucerna 1 serving = 5 scoops \+ 200 ml water \(228 kcal/); assert.match(en, /17:00  Snack replacement: Glucerna 1 serving/);
  const thin = { ...a, weight: 50 }, et = S.compose({ f: ['poor_intake'] }, Calc.compute(thin), 'en', '', thin);
  assert.match(et, /11:00  Glucerna 1 serving/); assert.match(et, /22:00  Glucerna 1 serving/); assert.match(et, /laban, yoghurt/); assert.match(et, /BMI < 18.5/);
  const mid = { ...a, weight: 60 }, em = S.compose({ f: ['poor_intake'] }, Calc.compute(mid), 'en', '', mid);
  assert.match(em, /08:00  Partial breakfast replacement: Glucerna 1 serving = 5 scoops \+ 200 ml water/); assert.equal((em.match(/Glucerna 1 serving/g) || []).length, 1);
});
t('oncology patient: ProSure, ESPEN target, symptom tips, food safety on chemo', () => {
  const a = { ...base, intakeKcal: 1000, mods: { oncology: { on: true, impact: ['nausea'], treat: ['chemo'] } } }, o = Calc.compute(a);
  const en = S.compose({ f: ['supplement'] }, o, 'en', '', a);
  assert.match(en, /Target 1,750 kcal · 105 g protein \(ESPEN oncology\)/); assert.match(en, /Daily plan \(ProSure\)/);
  assert.match(en, /cold or room-temperature/); assert.match(en, /raw or undercooked/);
});
t('supplement preparation from the product library; missing values flagged', () => {
  global.Products = require(path.join(dir, 'products.js'));
  const P = global.Products.merged(null), g = P.find((p) => p.id === 'glucerna'), pr = P.find((p) => p.id === 'prosure');
  assert.match(S.suppLine(P[0], 2, 'ar'), /إنشور كومبليت 2 حصص = 12 سكوب \+ 390 مل ماي \(460 kcal/);
  assert.match(S.suppLine(g, 2, 'ar'), /جلوسيرنا 2 حصص = 10 سكوب \+ 400 مل ماي \(456 kcal/);
  assert.match(S.suppLine(pr, 1, 'en'), /ProSure 1 serving = 9 scoops \+ 190 ml water \(302 kcal/);
});
t('NPO: fluids by mouth -> soups + supplement; N.G tube -> feeds; nothing by mouth -> no oral plan', () => {
  global.MealPlan = require(path.join(dir, 'mealplan.js')); global.Mods = require(path.join(dir, 'modules.js'));
  S.setProducts(global.Products.merged(null));
  const a = { ...base, npo: true, npoRoute: 'oral' }, o = Calc.compute(a); // gap 2,100 -> 6 servings max (9 needed)
  const oral = S.compose({ f: [] }, o, 'en', '', a);
  assert.match(oral, /NPO · oral fluids only/); assert.match(oral, /08:00  lentil soup/); assert.match(oral, /11:00  Ensure Complete 2 servings = 12 scoops \+ 390 ml water/); assert.match(oral, /more than 6 servings/);
  const ng = S.compose({ f: [] }, o, 'en', '', { ...a, npoRoute: 'ng' });
  assert.match(ng, /23:00  Ensure Complete 1 serving = 6 scoops \+ 195 ml water \(230 kcal, 8.6 g\) by N.G tube/); assert.ok(!/soup/.test(ng));
  assert.match(S.compose({ f: [] }, o, 'en', '', { ...a, npoRoute: 'none' }), /Nothing by mouth: no oral plan/);
});
t('weight management drives the smart note', () => {
  const a = { ...base, intakeKcal: 2000, mods: { weight: { on: true, goal: 'loss', life: 'sed', app: 'snacks', reason: 'stress eating', chronic: 'ضغط' } } };
  a.weight = 95; const o = Calc.compute(a), en = S.compose({ f: [] }, o, 'en', '', a);
  assert.match(en, /Weight management: Weight loss · BMI 32.9 · 95 kg/); assert.match(en, /Reason: stress eating/);
  assert.match(en, /Day 1 of the weekly plan/); assert.match(en, /17:00  Ensure Complete 1 serving = 6 scoops/); assert.match(en, /snacks are fruit or cucumber only/); assert.match(en, /pickles/);
});
t('diabetes: 4-week plan line, Ensure warning, high-GI foods, cancer + diabetes, tube feeding', () => {
  global.Mods = require(path.join(dir, 'modules.js'));
  const a = { ...base, mods: { diabetes: { on: true, type: 't2', dur: 'new', rx: 'none' } } }, o = Calc.compute(a);
  const en = S.compose({ f: ['poor_intake'] }, o, 'en', '', a), ar = S.compose({ f: ['poor_intake'] }, o, 'ar', '', a);
  assert.match(en, /4-week plan \(newly diagnosed type 2, no medicine; Peng 2019\)/); assert.match(ar, /خطة 4 أسابيع/);
  assert.ok(!/stable|myo-inositol/i.test(en));
  assert.match(en, /white rice, white bread or boiled potato/);
  const old = { ...a, mods: { diabetes: { on: true, type: 't2', dur: 'long', rx: 'insulin' } } }, eo = S.compose({ f: ['poor_intake'] }, Calc.compute(old), 'en', '', old);
  assert.ok(!/4-week plan/.test(eo)); assert.match(eo, /Chee 2017/); assert.match(eo, /insulin: risk of low glucose/);
  assert.match(S.compose({ f: ['supplement'], prod: 'ensure' }, o, 'en', '', a), /less than Ensure \(Devitt 2013\)/);
  const oc = { ...a, mods: { ...a.mods, oncology: { on: true } } };
  assert.match(S.compose({ f: ['supplement'] }, Calc.compute(oc), 'en', '', oc), /Diabetes with cancer/);
  const ng = { ...a, npo: true, npoRoute: 'ng' };
  assert.match(S.compose({}, Calc.compute(ng), 'en', '', ng), /ESPEN 2017/);
});
console.log(`smart tests passed: ${n}`);
