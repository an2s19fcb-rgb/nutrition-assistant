const assert = require('assert'); const path = require('path');
global.Calc = require(path.join(process.argv[2], 'calc.js')); const M = require(path.join(process.argv[2], 'modules.js'));
let n = 0; const t = (name, fn) => { fn(); n++; };
const has = (fl, re) => fl.some((f) => re.test(f.en));
const a = { age: 50, gender: 'm', height: 170, weight: 90, activity: 'out', injury: 'none', proteinLevel: 'normal', proteinFactor: 0.8, intakeKcal: 2500 };
const o = Calc.compute(a);
t('diabetes thresholds (all fields optional)', () => {
  assert.strictEqual(M.diabetes({}).length, 0);
  assert.ok(has(M.diabetes({ hba1c: 9.4 }), /very high/)); assert.ok(has(M.diabetes({ hba1c: 7.2 }), /above the common target/)); assert.ok(has(M.diabetes({ hba1c: 6.4 }), /within/));
  assert.ok(has(M.diabetes({ glucose: 50 }), /< 54/)); assert.ok(has(M.diabetes({ glucose: 65 }), /hypoglycaemia \(< 70\)/));
  assert.ok(has(M.diabetes({ glucose: 220 }), /140–180/)); assert.ok(has(M.diabetes({ glucose: 350 }), /severe hyperglycaemia/)); assert.strictEqual(M.diabetes({ glucose: 150 }).length, 0);
  assert.ok(has(M.diabetes({ rbg: 220 }), /140–180/)); // older records
});
t('diabetes: routine and sugary foods; 6 fields', () => {
  assert.deepStrictEqual(M.SCHEMA.diabetes.fields.map((f) => f.k), ['type', 'dur', 'rx', 'glucose', 'hba1c', 'diet']);
  assert.ok(has(M.diabetes({ diet: ['skips'] }), /Skips meals/)); assert.ok(has(M.diabetes({ diet: ['drinks'] }), /Sweetened drinks/));
  assert.ok(has(M.diabetes({}, { foods: [{ id: 'dates' }, { id: 'kunafa' }, { id: 'fish' }] }), /Dates, Kunafa\./));
});
t('oncology: ESPEN replaces the sheet requirement for oncology patients only', () => {
  assert.deepStrictEqual(M.SCHEMA.oncology.fields.map((f) => f.k), ['site', 'stage', 'treat', 'impact', 'kcalkg', 'pkg']);
  const base = { ...a, injury: 'inf_severe' }; // sheet: 2250 x 1.3 x 1.8 = 5265
  assert.strictEqual(Calc.compute(base).total, 5265); assert.strictEqual(Calc.compute(base).basis, 'sheet');
  const on = { ...base, mods: { oncology: { on: true } } }, oo = Calc.compute(on);
  assert.strictEqual(oo.basis, 'espen'); assert.strictEqual(oo.total, 2700); assert.strictEqual(oo.protein, 108); assert.strictEqual(oo.sheetTotal, 5265); // out of bed 30 kcal/kg, no impact 1.2 g/kg
  const bed = Calc.compute({ ...on, activity: 'bed', mods: { oncology: { on: true, impact: ['nausea'] } } });
  assert.strictEqual(bed.total, 2250); assert.strictEqual(bed.protein, 135); // 25 kcal/kg, 1.5 g/kg
  const man = Calc.compute({ ...on, mods: { oncology: { on: true, kcalkg: '27', pkg: '1' } } });
  assert.strictEqual(man.total, 2430); assert.strictEqual(man.protein, 90);
  assert.strictEqual(Calc.compute({ ...base, mods: { oncology: { on: false } } }).total, 5265);
  assert.strictEqual(Calc.compute({ ...on, intakeKcal: 2000 }).balance, 700);
  const r = M.oncology(on.mods.oncology, on, oo); assert.ok(has(r.flags, /ESPEN \(Arends 2017\): 30 kcal\/kg = 2700 kcal\/day/)); assert.ok(has(r.flags, /sheet result 5265 kcal/));
  assert.ok(has(M.oncology({ impact: ['appetite'] }, a, o).flags, /Nutrition impact/));
  assert.ok(has(M.oncology({ impact: ['swallow'] }, a, o).flags, /Swallowing/));
});
global.MealPlan = require(path.join(process.argv[2], 'mealplan.js'));
const Pd = require(path.join(process.argv[2], 'products.js')), PL = Pd.merged(null);
const ctx = { products: PL };
t('weight: fields are the ones Ayub listed', () => {
  assert.deepStrictEqual(M.SCHEMA.weight.fields.map((f) => f.k), ['curW', 'goal', 'reason', 'trend', 'life', 'app', 'chronic', 'drugs']);
  assert.deepStrictEqual(M.SCHEMA.weight.fields.find((f) => f.k === 'trend').opts.map((x) => x.ar), ['في زيادة', 'في نزول']);
  assert.deepStrictEqual(M.SCHEMA.weight.fields.find((f) => f.k === 'life').opts.map((x) => x.ar), ['خامل', 'متوسط', 'عادي', 'كثير']);
  assert.deepStrictEqual(M.SCHEMA.weight.fields.find((f) => f.k === 'app').opts.map((x) => x.ar), ['قليلة محدودة', 'عادية روتين', 'زيادة من كل شيء', 'زيادة في السناكز فقط']);
});
t('weight: current weight is automatic, Mifflin x lifestyle, -500 / +500 / 0', () => {
  // a: 50 y man, 170 cm, 90 kg: BMR 900 + 1062.5 - 250 + 5 = 1717.5
  const l = M.weight({ goal: 'loss', life: 'mod' }, a, o, ctx);
  assert.strictEqual(l.curW, 90); assert.strictEqual(l.bmr, 1717.5); assert.strictEqual(l.eer, 2362); assert.strictEqual(l.target, 1862);
  assert.strictEqual(l.refW, 72.2); assert.strictEqual(l.pf, 1.2); assert.strictEqual(l.protein, 86.6); // BMI 31.1 -> reference weight at BMI 25
  assert.strictEqual(M.weight({ goal: 'gain', life: 'sed' }, a, o, ctx).target, Math.round(1717.5 * 1.2) + 500);
  assert.strictEqual(M.weight({ goal: 'maintain', life: 'high' }, a, o, ctx).target, Math.round(1717.5 * 1.725));
  assert.strictEqual(M.weight({ goal: 'maintain', life: 'normal', adjKcal: 2000 }, a, o, ctx).target, 2000);
  assert.strictEqual(M.weight({ goal: 'loss' }, a, o, ctx).target, null); // lifestyle missing
});
t('weight: suggested plan from BMI', () => {
  assert.strictEqual(M.weight({}, a, o).suggest, 'loss');
  const thin = { ...a, weight: 50 }; assert.strictEqual(M.weight({}, thin, Calc.compute(thin)).suggest, 'gain');
  const n = { ...a, weight: 65 }; assert.strictEqual(M.weight({}, n, Calc.compute(n)).suggest, 'maintain');
});
t('weight: loss floor and safety blocks', () => {
  const f = { ...a, gender: 'f', weight: 60, height: 150, age: 70 }; const r = M.weight({ goal: 'loss', life: 'sed' }, f, Calc.compute(f), ctx);
  assert.strictEqual(r.target, 1200); assert.ok(has(r.flags, /Deficit limited/));
  const thin = { ...a, weight: 50 }; assert.strictEqual(M.weight({ goal: 'loss', life: 'sed' }, thin, Calc.compute(thin), ctx).blocked, true);
  assert.strictEqual(M.weight({ goal: 'loss', life: 'sed' }, a, o, { ...ctx, findings: ['poor_intake'] }).blocked, true);
  const ov = M.weight({ goal: 'loss', life: 'sed', override: true, overrideWhy: 'x' }, thin, Calc.compute(thin), ctx); assert.strictEqual(ov.blocked, false); assert.ok(ov.plan);
  assert.ok(has(M.weight({ goal: 'loss', life: 'sed', trend: 'down' }, a, o, ctx).flags, /already decreasing/));
});
t('weight: diseases and medications from free text', () => {
  const r = M.weight({ goal: 'loss', life: 'sed', chronic: 'سكر وضغط ونقرس', drugs: 'انسولين وكورتيزون' }, a, o, ctx);
  assert.ok(r.cond.dm && r.cond.htn && r.cond.gout && r.cond.insulin && r.cond.steroid); assert.strictEqual(r.prod.id, 'glucerna');
  const items = r.plan.days.flatMap((d) => d.slots.flatMap((s) => (s.items || []).map((x) => x.id)));
  assert.ok(!items.includes('bread_wheat') && !items.includes('olives') && !items.includes('lamb') && !items.includes('kabab') && !items.includes('dates'));
  assert.ok(has(r.flags, /Steroids/)); assert.ok(has(r.flags, /Insulin/));
  const k = M.weight({ goal: 'gain', life: 'sed', chronic: 'فشل كلوي' }, a, o, ctx); assert.strictEqual(k.pf, 0.8); assert.strictEqual(k.servings, 0); assert.ok(has(k.flags, /KDIGO/));
  const onc = { ...a, mods: { oncology: { on: true } } }; assert.strictEqual(M.weight({ goal: 'maintain', life: 'sed' }, onc, Calc.compute(onc), ctx).prod.id, 'prosure');
});
t('weight: 7-day plan, sheet foods only, close to the target, supplement counted', () => {
  for (const goal of ['loss', 'gain', 'maintain']) {
    const r = M.weight({ goal, life: 'mod' }, { ...a, weight: 70 }, Calc.compute({ ...a, weight: 70 }), ctx);
    assert.strictEqual(r.plan.days.length, 7);
    for (const d of r.plan.days) {
      assert.ok(Math.abs(d.kcal - r.target) / r.target < 0.08, `${goal} day ${d.kcal} vs ${r.target}`);
      for (const s of d.slots) for (const x of s.items || []) assert.ok(Calc.FOODS.find((f) => f.id === x.id));
      const sp = d.slots.filter((s) => s.kind === 'supp'); assert.strictEqual(sp.length, r.servings); sp.forEach((s) => assert.strictEqual(s.kcal, 230));
    }
  }
  assert.strictEqual(M.weight({ goal: 'gain', life: 'mod', app: 'low' }, a, o, ctx).servings, 3);
  assert.strictEqual(M.weight({ goal: 'gain', life: 'mod', suppN: '1' }, a, o, ctx).servings, 1);
});
t('weight: progress tracker', () => {
  const r = M.weight({ log: [{ date: '2026-12-20', w: 88 }, { date: '2026-12-01', w: 90 }, { date: '2027-01-10', w: 85 }] }, a, o);
  assert.deepStrictEqual(r.log.map((x) => x.w), [90, 88, 85]); assert.strictEqual(r.change, -5); assert.strictEqual(r.firstBmi, 31.1); assert.strictEqual(r.lastBmi, 29.4);
});
t('weight: Glucerna follows the Abbott BMI plan', () => {
  const dm = (w) => { const x = { ...a, weight: w, mods: { diabetes: { on: true } } }; return M.weight({ goal: w < 55 ? 'gain' : w < 70 ? 'maintain' : 'loss', life: 'mod' }, x, Calc.compute(x), ctx); };
  const over = dm(90); assert.strictEqual(over.glu, 'over'); assert.strictEqual(over.servings, 2);
  for (const d of over.plan.days) { const b = d.slots[0], s2 = d.slots[3]; assert.strictEqual(b.kind, 'supp'); assert.strictEqual(b.rep, 'meal'); assert.strictEqual(s2.rep, 'snack'); assert.ok(Math.abs(d.kcal - over.target) / over.target < 0.1, `${d.kcal} vs ${over.target}`); }
  const mid = dm(60); assert.strictEqual(mid.glu, 'normal'); assert.strictEqual(mid.servings, 1); assert.ok(mid.plan.days.every((d) => d.slots[0].partial && d.slots[0].supp));
  const thin = dm(50); assert.strictEqual(thin.glu, 'under'); assert.deepStrictEqual(thin.plan.days[0].slots.filter((s) => s.kind === 'supp').map((s) => s.time), ['11:00', '22:00']);
  const x = { ...a, mods: { diabetes: { on: true } } }; assert.strictEqual(M.weight({ goal: 'loss', life: 'mod', suppN: '1' }, x, Calc.compute(x), ctx).glu, null);
});
t('diabetes pathway decided from the data: 4 weeks only for new type 2 without medicine; BMI >= 23 -> structured plan', () => {
  const thin = { weight: 60, height: 170 }, heavy = { weight: 90, height: 170 };
  assert.strictEqual(M.dmPath({ type: 't2', dur: 'new', rx: 'none' }, heavy), 'w4');
  assert.strictEqual(M.dmPath({ type: 't2', dur: 'new', rx: 'tabs' }, thin), null);
  assert.strictEqual(M.dmPath({ type: 't2', dur: 'long', rx: 'tabs' }, heavy), 'ow');
  assert.strictEqual(M.dmPath({ type: 't1', dur: 'new', rx: 'none' }, heavy), null);
  assert.strictEqual(M.dmPath({}, heavy), null);
  assert.ok(has(M.diabetes({ type: 't2', dur: 'new', rx: 'none' }, thin), /4-week Glucerna plan applies/));
  assert.ok(has(M.diabetes({ rx: 'insulin' }), /On insulin/));
  assert.ok(M.conditions({}, { mods: { diabetes: { on: true, rx: 'insulin' } } }).insulin);
});
console.log(`modules tests passed: ${n}`);
