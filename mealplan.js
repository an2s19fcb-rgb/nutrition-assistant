/* Weekly meal plan for Weight Management (loss / gain / maintain).
   Every food and its kcal / protein value comes from the Abbott sheet food table (Calc.FOODS);
   portions are scaled to the patient's energy and protein targets. Supplement values come from the product library.
   This is a proposal for the specialist to review, not a prescription. Pure functions. */
(function (root) {
  'use strict';
  const Calc = root.Calc || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const F = (id) => Calc.FOODS.find((f) => f.id === id);
  const r = (x, d = 0) => Calc.round(x, d);
  const kOf = (id, q) => { const f = F(id); return f.piece ? f.kcal * q : (f.kcal * q) / 100; };
  const pOf = (id, q) => { const f = F(id); return f.piece ? f.protein * q : (f.protein * q) / 100; };

  // Slots of the day. Supplements go in the between-meal slots.
  const SLOTS = [
    { id: 'b', time: '08:00', meal: true }, { id: 's1', time: '11:00' }, { id: 'l', time: '14:00', meal: true },
    { id: 's2', time: '17:00' }, { id: 'd', time: '20:00', meal: true }, { id: 's3', time: '22:00' }
  ];
  const SHARE = { b: 0.3, l: 0.4, d: 0.3 };

  // Meal templates (Iraqi dishes, built only from sheet foods).
  // p = protein item [id, min, max, step]; c = starch item that fills the energy [id, min, max, step]; x = fixed items [[id, q]]
  const B = [
    { en: 'Eggs, bread and salad', ar: 'بيض وخبز وسلطة', p: ['egg_1', 1, 3, 1], c: ['bread_wheat', 25, 250, 25], x: [['tomatoes', 100], ['cucumbers', 100], ['olives', 20]] },
    { en: 'Foul with olive oil and bread', ar: 'باقلاء (فول) بزيت الزيتون وخبز', p: ['egg_1', 0, 2, 1], c: ['bread_wheat', 25, 250, 25], x: [['foul', 200], ['olive_oil', 5], ['tomatoes', 100]] },
    { en: 'Boiled eggs, barley bread and cucumber', ar: 'بيض مسلوق وخبز شعير وخيار', p: ['egg_1', 1, 3, 1], c: ['barley_bread', 25, 225, 25], x: [['cucumbers', 150], ['olives', 20]] },
    { en: 'Omelette with tomato and bread', ar: 'عجة بالطماطة وخبز', p: ['egg_1', 1, 3, 1], c: ['bread_wheat', 25, 250, 25], x: [['tomatoes', 150], ['corn_oil', 5]] },
    { en: 'Foul, egg and barley bread', ar: 'فول وبيضة وخبز شعير', p: ['egg_1', 0, 2, 1], c: ['barley_bread', 25, 225, 25], x: [['foul', 150], ['cucumbers', 100]] },
    { en: 'Eggs with mushroom and bread', ar: 'بيض بالفطر وخبز', p: ['egg_1', 1, 3, 1], c: ['bread_wheat', 25, 250, 25], x: [['mushroom', 100], ['corn_oil', 5], ['cucumbers', 100]] },
    { en: 'Boiled eggs, bread, olives and tomato', ar: 'بيض مسلوق وخبز وزيتون وطماطة', p: ['egg_1', 1, 3, 1], c: ['bread_wheat', 25, 250, 25], x: [['olives', 30], ['tomatoes', 150]] }
  ];
  const L = [
    { en: 'Rice with okra stew and chicken', ar: 'تمن ومرق باميا ويا دجاج', p: ['chicken_thigh', 50, 250, 25], c: ['rice_oil', 50, 450, 25], x: [['okra', 150], ['tomatoes', 50]] },
    { en: 'Rice with eggplant stew and lamb', ar: 'تمن ومرق باذنجان ويا لحم', p: ['lamb', 50, 200, 25], c: ['rice_oil', 50, 450, 25], x: [['eggplant', 150], ['tomatoes', 50]], red: 1 },
    { en: 'Pasta with chicken breast and tomato', ar: 'معكرونة بصدر الدجاج والطماطة', p: ['chicken_breast', 50, 250, 25], c: ['pasta', 75, 500, 25], x: [['tomatoes', 100], ['corn_oil', 5]] },
    { en: 'Rice with grilled fish and salad', ar: 'تمن وسمك مشوي وسلطة', p: ['fish', 50, 250, 25], c: ['rice_oil', 50, 450, 25], x: [['tomatoes', 75], ['cucumbers', 75]] },
    { en: 'Kabab with bread and salad', ar: 'كباب ويا خبز وسلطة', p: ['kabab', 50, 250, 25], c: ['bread_wheat', 25, 250, 25], x: [['tomatoes', 100], ['cucumbers', 100]], red: 1 },
    { en: 'Rice with koussa stew and chicken', ar: 'تمن ومرق شجر (كوسا) ويا دجاج', p: ['chicken_breast', 50, 250, 25], c: ['rice_oil', 50, 450, 25], x: [['koussa', 150], ['tomatoes', 50]] },
    { en: 'Rice with potato and carrot stew and chicken', ar: 'تمن ومرق بطاطا وجزر ويا دجاج', p: ['chicken_thigh', 50, 250, 25], c: ['rice_oil', 50, 400, 25], x: [['potato', 100], ['carrots', 75]] }
  ];
  const D = [
    { en: 'Chicken sandwich with salad', ar: 'لفة دجاج ويا سلطة', p: ['chicken_breast', 50, 200, 25], c: ['bread_wheat', 25, 225, 25], x: [['tomatoes', 100], ['cucumbers', 100]] },
    { en: 'Eggs, bread and cucumber', ar: 'بيض وخبز وخيار', p: ['egg_1', 1, 3, 1], c: ['bread_wheat', 25, 225, 25], x: [['cucumbers', 150]] },
    { en: 'Foul with bread', ar: 'فول ويا خبز', p: ['egg_1', 0, 2, 1], c: ['bread_wheat', 25, 225, 25], x: [['foul', 200], ['olive_oil', 5], ['tomatoes', 75]] },
    { en: 'Chicken thigh, barley bread and salad', ar: 'فخذ دجاج وخبز شعير وسلطة', p: ['chicken_thigh', 50, 200, 25], c: ['barley_bread', 25, 200, 25], x: [['tomatoes', 100], ['cucumbers', 100]] },
    { en: 'Potato with eggs', ar: 'بطاطا ويا بيض', p: ['egg_1', 1, 3, 1], c: ['potato', 100, 500, 50], x: [['tomatoes', 100], ['corn_oil', 5]] },
    { en: 'Grilled fish with bread and salad', ar: 'سمك مشوي ويا خبز وسلطة', p: ['fish', 50, 200, 25], c: ['bread_wheat', 25, 225, 25], x: [['cucumbers', 100], ['tomatoes', 75]] },
    { en: 'Chicken with mushroom and bread', ar: 'دجاج بالفطر ويا خبز', p: ['chicken_breast', 50, 200, 25], c: ['bread_wheat', 25, 225, 25], x: [['mushroom', 100], ['corn_oil', 5]] }
  ];
  // Snacks per goal (sheet foods only). dm = suitable for diabetes.
  const SN = {
    loss: [[['apple', 150]], [['orange', 150]], [['cucumbers', 200]], [['peach', 150]], [['strawberries', 150]], [['watermelon', 250]], [['apple', 100]]],
    maintain: [[['apple', 150], ['almonds', 10]], [['banana', 100]], [['orange', 150], ['almonds', 10]], [['grapes', 100]], [['peach', 150], ['cashews', 10]], [['strawberries', 150]], [['dates', 30]]],
    gain: [[['dates', 30], ['almonds', 20]], [['banana', 120], ['cashews', 20]], [['mohallabiah', 150]], [['custard', 150]], [['figs', 100], ['almonds', 20]], [['dates', 30], ['cashews', 20]], [['banana', 120], ['almonds', 20]]]
  };
  const SN_DM = {
    loss: [[['apple', 150]], [['orange', 150]], [['cucumbers', 200]], [['peach', 150]], [['strawberries', 150]], [['cucumbers', 150], ['tomatoes', 100]], [['apple', 100]]],
    maintain: [[['apple', 150], ['almonds', 10]], [['orange', 150]], [['strawberries', 150], ['almonds', 10]], [['peach', 150]], [['apple', 100], ['cashews', 10]], [['orange', 150]], [['strawberries', 150]]],
    gain: [[['apple', 150], ['almonds', 25]], [['orange', 150], ['cashews', 25]], [['strawberries', 150], ['almonds', 25]], [['peach', 150], ['almonds', 25]], [['apple', 150], ['cashews', 25]], [['orange', 150], ['almonds', 25]], [['peach', 150], ['cashews', 25]]]
  };
  const SUGARY = ['dates', 'raisins', 'grapes', 'figs', 'mohallabiah', 'custard', 'jelly', 'kunafa', 'chocolates', 'sugar', 'banana'];
  const SALTY = ['olives'];

  // Healthier swaps for a condition (keeps the dish, changes the item)
  function swap(id, cond) {
    if ((cond.heart || cond.gout) && (id === 'lamb' || id === 'kabab')) return 'chicken_breast';
    if (cond.dm && id === 'bread_wheat') return 'barley_bread';
    return id;
  }
  const stepRound = (q, step) => Math.round(q / step) * step;
  const clamp = (q, a, b) => Math.max(a, Math.min(b, q));

  function buildMeal(t, kcalT, protT, cond) {
    const pid = swap(t.p[0], cond), cid = swap(t.c[0], cond);
    const fixed = t.x.filter(([id]) => !(cond.htn && SALTY.includes(id)));
    let kx = 0, px = 0; for (const [id, q] of fixed) { kx += kOf(id, q); px += pOf(id, q); }
    // protein item meets the protein share (allowing for the starch's protein), starch fills the energy; two passes
    const pf = F(pid), pPer = pf.piece ? pf.protein : pf.protein / 100, cf = F(cid);
    let cmax = t.c[2]; if (cond.dm && (cid === 'rice_oil' || cid === 'pasta')) cmax = Math.min(cmax, 150); if (cond.dm && /bread/.test(cid)) cmax = Math.min(cmax, 100);
    const pmin = pid !== t.p[0] && !pf.piece ? 50 : t.p[1], pmax = pid !== t.p[0] && !pf.piece ? 250 : t.p[2];
    let pq = 0, cq = t.c[1];
    for (let i = 0; i < 2; i++) {
      pq = clamp(stepRound(Math.max(0, protT - px - pOf(cid, cq)) / pPer, t.p[3]), pmin, pmax);
      cq = clamp(stepRound(((kcalT - kx - kOf(pid, pq)) / cf.kcal) * 100, t.c[3]), t.c[1], cmax);
    }
    // energy still short (e.g. starch capped for diabetes): olive oil on the salad / food, 5 g steps up to 15 g
    const short = kcalT - kx - kOf(pid, pq) - kOf(cid, cq);
    const oil = short > 40 ? clamp(stepRound(short / 8.84, 5), 5, 15) : 0;
    const items = [[pid, pq], [cid, cq], ...fixed, ...(oil ? [['olive_oil', oil]] : [])].filter(([, q]) => q > 0).map(([id, q]) => ({ id, q, kcal: r(kOf(id, q), 1), protein: r(pOf(id, q), 1) }));
    return { name: { en: t.en, ar: t.ar }, items, kcal: r(items.reduce((s, x) => s + x.kcal, 0)), protein: r(items.reduce((s, x) => s + x.protein, 0), 1) };
  }
  const snackOf = (list) => { const items = list.map(([id, q]) => ({ id, q, kcal: r(kOf(id, q), 1), protein: r(pOf(id, q), 1) })); return { items, kcal: r(items.reduce((s, x) => s + x.kcal, 0)), protein: r(items.reduce((s, x) => s + x.protein, 0), 1) }; };

  /* opts: { goal, kcal, protein, cond:{dm,htn,heart,gout,ckd}, appetite, prod:{kcal,protein,id}, servings }
     Returns { days:[{ slots:[{ id, time, kind:'meal'|'snack'|'supp'|'', ... }], kcal, protein }], avgKcal, avgProtein } */
  function week(opts) {
    const { goal, kcal, protein } = opts; const cond = opts.cond || {};
    if (!goal || !kcal) return null;
    const P = protein || 0, sv = Math.max(0, Math.min(3, opts.servings || 0)), pk = opts.prod && opts.prod.kcal ? opts.prod.kcal : 0, pp = opts.prod && opts.prod.protein ? opts.prod.protein : 0;
    // which between-meal slots get the supplement / a snack
    const smallMeals = opts.appetite === 'low', glu = opts.glu || null; // glu: Abbott Glucerna plan (under / normal / over)
    const between = goal === 'gain' || smallMeals || glu === 'under' ? ['s1', 's2', 's3'] : ['s1', 's2'];
    const suppSlots = glu === 'under' ? ['s1', 's3'] : glu === 'over' ? ['b', 's2'] : glu === 'normal' ? ['b'] : sv >= 3 ? ['s1', 's2', 's3'] : sv === 2 ? ['s1', 's2'] : sv > 0 ? ['s2'] : [];
    const snackSlots = between.filter((s) => !suppSlots.includes(s));
    if (goal === 'loss' && opts.appetite !== 'low' && snackSlots.length > 1) snackSlots.splice(1); // one snack a day when losing weight
    const snackList = (cond.dm ? SN_DM : SN)[goal] || SN.maintain;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const snacks = snackSlots.map((s, j) => [s, snackOf(snackList[(i + j * 3) % 7])]);
      const sk = snacks.reduce((s, [, x]) => s + x.kcal, 0), spr = snacks.reduce((s, [, x]) => s + x.protein, 0);
      const mealK = Math.max(600, kcal - sv * pk - sk), mealP = Math.max(0, P - sv * pp - spr);
      // over: breakfast replaced by Glucerna; normal: breakfast partly replaced (Glucerna + a smaller breakfast)
      const sh = glu === 'over' ? { b: 0, l: 0.55, d: 0.45 } : SHARE;
      const ml = { l: buildMeal(L[i], mealK * sh.l, mealP * sh.l, cond), d: buildMeal(D[i], mealK * sh.d, mealP * sh.d, cond) };
      if (glu !== 'over') ml.b = buildMeal(B[i], mealK * SHARE.b, mealP * SHARE.b, cond);
      const slots = SLOTS.map((s) => {
        if (s.id === 'b' && glu === 'over') return { id: s.id, time: s.time, kind: 'supp', rep: 'meal', n: 1, kcal: pk, protein: pp };
        if (s.id === 'b' && glu === 'normal') { const m = ml.b; return { id: s.id, time: s.time, kind: 'meal', partial: true, ...m, supp: { n: 1, kcal: pk, protein: pp }, kcal: r(m.kcal + pk), protein: r(m.protein + pp, 1) }; }
        if (s.meal) return { id: s.id, time: s.time, kind: 'meal', ...ml[s.id] };
        if (glu === 'over' && s.id === 's2') return { id: s.id, time: s.time, kind: 'supp', rep: 'snack', n: 1, kcal: pk, protein: pp };
        if (suppSlots.includes(s.id)) return { id: s.id, time: s.time, kind: 'supp', n: 1, kcal: pk, protein: pp };
        const sn = snacks.find(([x]) => x === s.id); return sn ? { id: s.id, time: s.time, kind: 'snack', ...sn[1] } : { id: s.id, time: s.time, kind: '' };
      });
      // energy still short (starch caps, replaced breakfast): fill empty between-meal slots with a snack
      for (const x of slots) {
        const tot = slots.reduce((q, y) => q + (y.kcal || 0), 0); if (tot >= kcal * 0.93) break;
        if (x.kind === '' && x.id !== 'b') { const sn = snackOf(((cond.dm ? SN_DM : SN).gain)[i]); Object.assign(x, { kind: 'snack', ...sn }); }
      }
      const dk = r(slots.reduce((s, x) => s + (x.kcal || 0), 0)), dp = r(slots.reduce((s, x) => s + (x.protein || 0), 0), 1);
      days.push({ slots, kcal: dk, protein: dp });
    }
    return { days, avgKcal: r(days.reduce((s, d) => s + d.kcal, 0) / 7), avgProtein: r(days.reduce((s, d) => s + d.protein, 0) / 7, 1), servings: sv, cond };
  }

  // Short text for one slot (used by the table, report and smart note)
  function slotText(s, lang, prodName) {
    const ar = lang === 'ar';
    if (s.kind === 'supp') return `${prodName || ''} 1 ${ar ? 'حصة' : 'serving'}`;
    if (!s.items) return '';
    return s.items.map((x) => { const f = F(x.id); const n = ar ? f.ar : f.en; return f.piece === 'egg' ? `${x.q} ${ar ? (x.q === 1 ? 'بيضة' : 'بيض') : x.q === 1 ? 'egg' : 'eggs'}` : f.piece ? `${n} ×${x.q}` : `${n} ${x.q}${ar ? 'غ' : 'g'}`; }).join(ar ? '، ' : ', ');
  }

  const api = { SLOTS, B, L, D, SUGARY, week, slotText, buildMeal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MealPlan = api;
})(typeof self !== 'undefined' ? self : this);
