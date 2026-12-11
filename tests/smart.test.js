const assert = require('assert'); const path = require('path');
const dir = process.argv[2];
global.Calc = require(path.join(dir, 'calc.js')); const S = require(path.join(dir, 'smart.js'));
let n = 0; const t = (name, fn) => { fn(); n++; };
const base = { age: 60, gender: 'm', height: 170, weight: 70, activity: 'bed', injury: 'none', proteinLevel: 'normal', proteinFactor: 0.8, intakeKcal: 800, intakeProtein: 20 };
t('6 findings, each with recs and an avoid line, EN + AR', () => {
  assert.strictEqual(S.FINDINGS.length, 6);
  const o = Calc.compute(base);
  for (const f of S.FINDINGS) { const ls = S.lines(f.id, o); assert.ok(ls.length >= 4); assert.ok(ls.some((l) => l.kind === 'avoid')); ls.forEach((l) => { assert.ok(l.en && l.ar); assert.ok(!/undefined|NaN/.test(l.en + l.ar), l.id); }); }
});
t('meal plan follows intake ratio', () => {
  const lo = S.context(Calc.compute(base)); assert.strictEqual(lo.meals, 6); assert.deepStrictEqual(lo.times, ['7:00', '9:30', '12:00', '14:30', '17:00', '19:30']);
  const mid = S.context(Calc.compute({ ...base, intakeKcal: 1300 })); assert.strictEqual(mid.meals, 5); assert.strictEqual(mid.every, 3);
  const hi = S.context(Calc.compute({ ...base, intakeKcal: 1800 })); assert.strictEqual(hi.plan, 'main');
});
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
t('learns unticked lines and own additions', () => {
  const hist = [1, 2, 3].map((i) => ({ a: { ...base, smart: { f: ['poor_intake'], off: { 'poor_intake.chart': true }, extra: { poor_intake: 'Family to bring home food' + (i === 3 ? '\nOffer laban' : '') } } } }));
  const l = S.learned('poor_intake', hist); assert.deepStrictEqual(l.off, { 'poor_intake.chart': true }); assert.deepStrictEqual(l.extras, ['Family to bring home food', 'Offer laban']);
});
t('compose: sections, dedupe, off lines removed, both languages', () => {
  const o = Calc.compute(base);
  const sm = { f: ['poor_intake', 'low_appetite'], off: { 'poor_intake.chart': true }, extra: { poor_intake: 'Family to bring home food' } };
  const en = S.compose(sm, o, 'en', '2026-12-10');
  assert.match(en, /Findings: Poor oral intake; Reduced appetite/); assert.match(en, /6 small meals a day, every 2.5 h/);
  assert.strictEqual((en.match(/6 small meals/g) || []).length, 1); assert.ok(!/Record what is eaten/.test(en));
  assert.match(en, /Additional:\n• Family to bring home food/); assert.match(en, /Avoid:/); assert.match(en, /1,300 kcal/);
  assert.match(S.compose(sm, o, 'ar'), /ضعف المتناول الفموي/);
  assert.strictEqual(S.compose({ f: [] }, o, 'en'), '');
});
t('supplement servings from product library', () => {
  const P = require(path.join(dir, 'products.js')); S.setProducts(P.merged({}));
  const o = Calc.compute(base); // gap 1300 kcal
  const ln = S.lines('supplement', o).find((l) => l.id === 'supplement.servings').en;
  assert.match(ln, /Ensure Complete: 5.5 servings\/day \(1,265 kcal, 47.3 g protein\)/); assert.match(ln, /ProSure: 4.5 servings\/day \(1,359 kcal, 71.9 g protein\)/); assert.match(ln, /Glucerna: 6 servings/);
  S.setProducts([]);
});
console.log(`smart tests passed: ${n}`);
