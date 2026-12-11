const assert = require('assert');
const C = require(process.argv[2]);
let n = 0; const t = (name, fn) => { fn(); n++; };

const base = { age: 60, gender: 'm', height: 170, weight: 70, activity: 'bed', injury: 'none', proteinLevel: 'normal', proteinFactor: 0.8, intakeKcal: 1200 };

t('sheet example: 70 kg, bed, no injury', () => {
  const o = C.compute(base);
  assert.strictEqual(o.bee, 1750); assert.strictEqual(o.af, 1.2); assert.strictEqual(o.inj, 1.0);
  assert.strictEqual(o.total, 2100); assert.strictEqual(o.protein, 56);
  assert.strictEqual(o.balance, 900); assert.strictEqual(o.balanceType, 'deficit');
  assert.strictEqual(o.bmi, 24.2); assert.strictEqual(o.bmiCat, 'normal');
  assert.deepStrictEqual(o.missing, []);
});
t('every injury factor matches sheet', () => {
  const exp = { none: 1, inf_mild: 1.2, inf_moderate: 1.5, inf_severe: 1.8, tr_skeletal: 1.35, tr_blunt: 1.35, tr_head: 1.6, su_minor: 1.1, su_major: 1.2, bu_40: 1.5, bu_100: 2.1 };
  for (const [id, f] of Object.entries(exp)) {
    const o = C.compute({ ...base, injury: id });
    assert.strictEqual(o.inj, f, id);
    assert.strictEqual(o.total, C.round(1750 * 1.2 * f, 2), id);
  }
  assert.strictEqual(C.INJURY.length, 11);
});
t('out of bed + head injury, 82.5 kg', () => {
  const o = C.compute({ ...base, weight: 82.5, activity: 'out', injury: 'tr_head' });
  assert.strictEqual(o.bee, 2062.5); assert.strictEqual(o.total, 4290); // 2062.5*1.3*1.6
});
t('burns 100%, out of bed', () => {
  const o = C.compute({ ...base, weight: 60, activity: 'out', injury: 'bu_100' });
  assert.strictEqual(o.total, 4095); // 1500*1.3*2.1
});
t('protein ranges and steps', () => {
  assert.deepStrictEqual(C.proteinSteps('normal'), [0.8]);
  assert.deepStrictEqual(C.proteinSteps('mild'), [0.8, 0.9, 1.0]);
  assert.deepStrictEqual(C.proteinSteps('moderate'), [1.0, 1.1, 1.2, 1.3, 1.4, 1.5]);
  assert.deepStrictEqual(C.proteinSteps('severe'), [1.5, 1.6, 1.7, 1.8, 1.9, 2.0]);
  const o = C.compute({ ...base, proteinLevel: 'severe', proteinFactor: 1.7 });
  assert.strictEqual(o.protein, 119);
  const bad = C.compute({ ...base, proteinLevel: 'mild', proteinFactor: 1.5 });
  assert.strictEqual(bad.protein, null); assert.ok(bad.warnings.includes('protein_out_of_range'));
});
t('surplus and met', () => {
  assert.strictEqual(C.compute({ ...base, intakeKcal: 2500 }).balanceType, 'surplus');
  assert.strictEqual(C.compute({ ...base, intakeKcal: 2500 }).balance, -400);
  assert.strictEqual(C.compute({ ...base, intakeKcal: 2100 }).balanceType, 'met');
});
t('NPO means zero intake', () => {
  const o = C.compute({ ...base, npo: true, intakeKcal: 900 });
  assert.strictEqual(o.intake, 0); assert.strictEqual(o.balance, 2100);
});
t('missing inputs flagged, nothing invented', () => {
  const o = C.compute({});
  assert.deepStrictEqual(o.missing, ['age', 'gender', 'height', 'weight', 'activity', 'injury', 'proteinLevel', 'intake']);
  assert.strictEqual(o.total, null); assert.strictEqual(o.bmi, null); assert.strictEqual(o.protein, null);
  const p = C.compute({ ...base, proteinFactor: '' , proteinLevel: 'moderate'});
  assert.ok(p.missing.includes('proteinFactor'));
});
t('children: no adult BMI category', () => {
  const o = C.compute({ ...base, age: 10, height: 140, weight: 32 });
  assert.strictEqual(o.bmiCat, 'pediatric'); assert.ok(o.warnings.includes('pediatric'));
});
t('implausible values warned', () => {
  const o = C.compute({ ...base, weight: 500, height: 20 });
  assert.ok(o.warnings.includes('range_weight')); assert.ok(o.warnings.includes('range_height'));
});
t('comma decimal input', () => { assert.strictEqual(C.compute({ ...base, weight: '70,5' }).bee, 1762.5); });
t('BMI categories boundaries', () => {
  assert.strictEqual(C.bmiCategory(18.4, 40), 'under'); assert.strictEqual(C.bmiCategory(18.5, 40), 'normal');
  assert.strictEqual(C.bmiCategory(25, 40), 'over'); assert.strictEqual(C.bmiCategory(30, 40), 'obese');
});
t('food table: 49 items, values as on sheet', () => {
  assert.strictEqual(C.FOODS.length, 49);
  const f = (id) => C.FOODS.find((x) => x.id === id);
  assert.deepStrictEqual([f('kunafa').kcal, f('kunafa').protein], [329, 6.2]);
  assert.deepStrictEqual([f('chicken_breast').kcal, f('chicken_breast').protein, f('chicken_breast').hbv], [149, 28, true]);
  assert.strictEqual(f('egg_1').piece, 'egg'); assert.strictEqual(f('falafel_1').kcal, 245);
  const sum = C.FOODS.reduce((a, x) => a + x.kcal, 0); assert.strictEqual(sum, 11805); assert.strictEqual(C.round(C.FOODS.reduce((a, x) => a + x.protein, 0), 1), 297.7);
});
t('food totals: grams and pieces', () => {
  const ft = C.foodTotals([{ id: 'bread_wheat', q: 150 }, { id: 'egg_1', q: 2 }, { id: 'falafel_1', q: 1 }]);
  assert.strictEqual(ft.kcal, 770); assert.strictEqual(ft.protein, 39.6);
});
t('foods replace approximate intake; EN/PN added', () => {
  const o = C.compute({ ...base, intakeKcal: 5000, foods: [{ id: 'rice_oil', q: 200, manual: true }], enKcal: 500, enProtein: 20 });
  assert.strictEqual(o.oralK, 302); assert.strictEqual(o.intake, 802); assert.strictEqual(o.balance, 1298);
  assert.strictEqual(o.intakeP, 25.2);
});
t('NPO zeroes oral intake but keeps EN/PN', () => {
  const o = C.compute({ ...base, npo: true, foods: [{ id: 'dates', q: 100, manual: true }], pnKcal: 1000, pnProtein: 50 });
  assert.strictEqual(o.oralK, 0); assert.strictEqual(o.intake, 1000); assert.strictEqual(o.balance, 1100); assert.strictEqual(o.intakeP, 50);
});
t('estimate: every food has a portion', () => { for (const f of C.FOODS) assert.ok(C.PORTION[f.id] > 0, f.id); });
t('estimate: healthy 70 kg man out of bed gets typical portions', () => {
  const a = { weight: 70, age: 40, gender: 'm', activity: 'out', injury: 'none' };
  assert.strictEqual(C.intakeFactor(a), 1);
  assert.strictEqual(C.estimateQty('egg_1', a), 2); assert.strictEqual(C.estimateQty('rice_oil', a), 200); assert.strictEqual(C.estimateQty('sugar', a), 10);
});
t('estimate: elderly bedridden woman with severe infection eats less', () => {
  const a = { weight: 55, age: 80, gender: 'f', activity: 'bed', injury: 'inf_severe' };
  const f = C.intakeFactor(a); assert.ok(f < 0.4 && f >= 0.3, f);
  assert.strictEqual(C.estimateQty('egg_1', a), 1); assert.strictEqual(C.estimateQty('rice_oil', a), 75);
});
t('estimate: manual quantities are kept', () => {
  const o = C.compute({ ...base, foods: [{ id: 'egg_1', q: 4, manual: true }, { id: 'rice_oil' }] });
  assert.strictEqual(o.foods[0].q, 4); assert.ok(o.foods[1].q > 0); assert.strictEqual(o.estimated, true);
  assert.strictEqual(o.oralK, C.round(72 * 4 + 151 * o.foods[1].q / 100, 0));
});
t('estimate: follows patient changes', () => {
  const a = { ...base, activity: 'out', injury: 'none', age: 40, foods: [{ id: 'chicken_breast' }] };
  const k1 = C.compute(a).oralK, k2 = C.compute({ ...a, injury: 'bu_100' }).oralK; assert.ok(k2 < k1);
});
console.log(`calc tests passed: ${n}`);
