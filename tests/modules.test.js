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
t('diabetes: routine and sugary foods; only 4 fields', () => {
  assert.deepStrictEqual(M.SCHEMA.diabetes.fields.map((f) => f.k), ['type', 'glucose', 'hba1c', 'diet']);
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
t('weight: Mifflin, loss plan, expected change', () => {
  const r = M.weight({ goal: 'loss', method: 'mifflin', pal: 'light', targetW: 80, weeks: 20, pf: 1.0 }, a, o);
  assert.strictEqual(r.eer, Math.round((900 + 1062.5 - 250 + 5) * 1.375)); // 2362
  assert.strictEqual(r.rate, -0.5); assert.strictEqual(r.adj, -550); assert.strictEqual(r.target, r.eer - 550);
  assert.strictEqual(r.expected, -10); assert.strictEqual(r.protein, 90); assert.strictEqual(r.targetBmi, 27.7); assert.strictEqual(r.blocked, false);
});
t('weight: women Mifflin, kcal/kg, sheet methods', () => {
  const f = { ...a, gender: 'f' }; assert.strictEqual(M.weight({ goal: 'maintain', method: 'mifflin', pal: 'sed' }, f, Calc.compute(f)).eer, Math.round((900 + 1062.5 - 250 - 161) * 1.2));
  assert.strictEqual(M.weight({ goal: 'maintain', method: 'kcalkg', kcalkg: 25 }, a, o).target, 2250);
  assert.strictEqual(M.weight({ goal: 'maintain', method: 'sheet' }, a, o).target, 2925);
  assert.strictEqual(M.weight({ goal: 'maintain', method: 'sheet', adjKcal: 2400 }, a, o).target, 2400);
});
t('weight: loss blocked for malnutrition / unintentional loss / cancer / pregnancy / child', () => {
  const thin = { ...a, weight: 50 }; const ot = Calc.compute(thin);
  assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 45, weeks: 8 }, thin, ot).blocked, true);
  assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20, usualW: 100 }, a, o).blocked, true);
  assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20 }, a, o, { findings: ['poor_intake'] }).blocked, true);
  assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20 }, a, o, { oncologyRisk: true }).blocked, true);
  assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20, pregnant: 'yes' }, a, o).blocked, true);
  const kid = { ...a, age: 16 }; assert.strictEqual(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20 }, kid, Calc.compute(kid)).blocked, true);
  const b = M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20, usualW: 100 }, a, o); assert.strictEqual(b.target, null);
  const ov = M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 20, usualW: 100, override: true, overrideWhy: 'Obesity before illness' }, a, o);
  assert.strictEqual(ov.blocked, false); assert.ok(ov.target > 0); assert.ok(has(ov.flags, /override/));
  assert.strictEqual(M.weight({ goal: 'gain', method: 'sheet', targetW: 60, weeks: 12 }, thin, ot).blocked, false);
});
t('weight: safety warnings', () => {
  assert.ok(has(M.weight({ goal: 'loss', method: 'sheet', targetW: 80, weeks: 4 }, a, o).flags, /faster than/));
  assert.ok(has(M.weight({ edema: 'moderate' }, a, o).flags, /Oedema/)); assert.ok(has(M.weight({ ascites: 'yes' }, a, o).flags, /Ascites/));
  assert.ok(has(M.weight({ goal: 'loss', method: 'sheet', targetW: 95, weeks: 8 }, a, o).flags, /does not match/));
  assert.ok(has(M.weight({ goal: 'loss', method: 'kcalkg', kcalkg: 20, targetW: 80, weeks: 12, adjKcal: 1100 }, a, o).flags, /below 1500/));
});
t('weight: progress tracker', () => {
  const r = M.weight({ targetW: 80, log: [{ date: '2026-12-20', w: 88 }, { date: '2026-12-01', w: 90 }, { date: '2027-01-10', w: 85 }] }, a, o);
  assert.deepStrictEqual(r.log.map((x) => x.w), [90, 88, 85]); assert.strictEqual(r.change, -5); assert.strictEqual(r.progress, 50); assert.strictEqual(r.firstBmi, 31.1); assert.strictEqual(r.lastBmi, 29.4);
});
console.log(`modules tests passed: ${n}`);
