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
  assert.match(en, /Daily plan \(Ensure Complete\):\n08:00  Small meal\n11:00  Ensure Complete 1 serving \(230 kcal, 8.6 g\)\n14:00  Small meal\n17:00  Ensure Complete 1 serving/);
  assert.match(en, /22:00  Snack/); assert.match(en, /Add protein: 100 g Fish \(23 g\)/); assert.match(en, /Avoid: skipping meals/);
  assert.ok(en.split('\n').length < 20, 'short'); assert.ok(!/undefined|NaN/.test(en));
  assert.strictEqual(S.compose({ f: [] }, o, 'en'), '');
  assert.match(S.compose({ f: ['poor_intake'] }, o, 'ar', '', a), /الخطة اليومية \(إنشور كومبليت\)/);
});
t('half servings, more than 3, product choice', () => {
  const a = { ...base, intakeKcal: 1990 }, o = Calc.compute(a); // gap 110 -> 0.5 serving
  assert.match(S.compose({ f: ['supplement'] }, o, 'en', '', a), /11:00  Ensure Complete ½ serving \(115 kcal/);
  const big = S.compose({ f: ['supplement'] }, Calc.compute(base), 'en', '', base); assert.match(big, /more than 3 servings/);
  assert.match(S.compose({ f: ['supplement'], prod: 'prosure' }, o, 'en', '', a), /ProSure ½ serving/);
});
t('diabetes patient: Glucerna, plate method, no sugar', () => {
  const a = { ...base, intakeKcal: 1650, mods: { diabetes: { on: true } } }, o = Calc.compute(a);
  const en = S.compose({ f: ['poor_intake'] }, o, 'en', '', a);
  assert.match(en, /Daily plan \(Glucerna\)/); assert.match(en, /½ plate vegetables/); assert.match(en, /laban, yoghurt/); assert.match(en, /sugar, sweets, juice/);
  assert.ok(!/dates, custard/.test(en));
});
t('oncology patient: ProSure, ESPEN target, symptom tips, food safety on chemo', () => {
  const a = { ...base, intakeKcal: 1000, mods: { oncology: { on: true, impact: ['nausea'], treat: ['chemo'] } } }, o = Calc.compute(a);
  const en = S.compose({ f: ['supplement'] }, o, 'en', '', a);
  assert.match(en, /Target 1,750 kcal · 105 g protein \(ESPEN oncology\)/); assert.match(en, /Daily plan \(ProSure\)/);
  assert.match(en, /cold or room-temperature/); assert.match(en, /raw or undercooked/);
});
console.log(`smart tests passed: ${n}`);
