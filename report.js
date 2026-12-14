/* Patient report (HTML for screen/PDF), Excel rows, and day statistics. Depends on Calc, Smart. */
(function (root) {
  'use strict';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 0) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d }));
  const ff = (f) => (f === null || f === undefined ? '—' : Number.isInteger(f) ? f.toFixed(1) : String(f));

  function labels(T, a) {
    const act = Calc.ACTIVITY.find((x) => x.id === a.activity), inj = Calc.INJURY.find((x) => x.id === a.injury);
    return {
      gender: a.gender === 'm' ? T.male : a.gender === 'f' ? T.female : '—',
      activity: act ? T[act.id] : '—',
      injury: inj ? (inj.group === 'none' ? T.inj.none : `${T.grp[inj.group]} · ${T.inj[inj.id]}`) : '—',
      level: a.proteinLevel ? T.lvl[a.proteinLevel] : '—'
    };
  }


  // Optional modules for report/excel
  function modData(a, T, lang) {
    const L = (x) => (lang === 'ar' ? x.ar : x.en), out = [];
    if (!root.Mods || !a.mods) return out;
    const o = Calc.compute(a);
    for (const id of ['diabetes', 'oncology', 'weight']) {
      const m = a.mods[id]; if (!m || !m.on) continue;
      const S = Mods.SCHEMA[id], rows = [];
      for (const f of S.fields) {
        const v = m[f.k]; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
        const show = f.opts && f.t !== 'sel' ? (Array.isArray(v) ? v : [v]).map((x) => { const op = f.opts.find((q) => q.id === x); return op ? L(op) : x; }).join(', ') : v + (f.unit ? ' ' + L(f.unit) : '');
        rows.push([L(f), show]);
      }
      let flags = [], plan = '';
      if (id === 'diabetes') flags = Mods.diabetes(m, a);
      if (id === 'oncology') { const r = Mods.oncology(m, a, o); if (r.lossPct !== null) rows.push([T.lossPctL, r.lossPct + '%']); flags = r.flags; }
      if (id === 'weight') {
        const onc = a.mods.oncology && a.mods.oncology.on ? Mods.oncology(a.mods.oncology, a, o) : null;
        const r = Mods.weight(m, a, o, { findings: (a.smart && a.smart.f) || [], oncologyRisk: !!onc, products: root.Smart && root.Products ? prodsNow() : [] });
        if (r.curW !== null) rows.unshift([T.wmCurW, `${r.curW} kg${r.bmi !== null ? ' · BMI ' + r.bmi : ''}`]);
        if (r.eer !== null) rows.push([T.wmEer, `${r.bmr} × ${r.pal} = ${r.eer} kcal`]);
        if (r.adj !== null && r.adj !== 0) rows.push([T.wmAdjL, r.adj + ' kcal']);
        if (r.target !== null) rows.push([T.wmTarget, `${r.target} kcal · ${m.approved ? T.approvedS : T.proposed}`]);
        if (r.protein !== null) rows.push([T.wmProtein, `${r.protein} g (${r.pf} g/kg × ${r.refW} kg)`]);
        if (r.prod && r.servings) rows.push([T.smProd, `${lang === 'ar' ? r.prod.ar : r.prod.name} × ${r.servings} ${T.wmPerDay}`]);
        if (r.log.length) rows.push([T.wmLog, r.log.map((x) => `${x.date}: ${x.w} kg`).join(' · ')]);
        flags = r.flags;
        if (r.plan && !a.npo) plan = planTable(r, lang, T);
      }
      out.push({ id, title: L(S), rows, flags: flags.map((f) => L(f)), plan });
    }
    return out;
  }

  // Full report as an HTML fragment (always light, fixed width when printed)
  function html(rec, T, lang) {
    const a = rec.a, o = Calc.compute(a), L = labels(T, a);
    const foodName = (f) => (lang === 'ar' ? f.ar : f.en);
    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`;
    const bal = o.balance === null ? '—' : `${fmt(Math.abs(o.balance))} kcal · ${esc(o.balanceType === 'deficit' ? T.deficit : o.balanceType === 'surplus' ? T.surplus : T.met)}`;
    const foods = (o.foods || []).map((it) => { const f = Calc.FOODS.find((x) => x.id === it.id); const t = Calc.foodTotals([it]); return f ? `<tr><td>${esc(foodName(f))}${f.hbv ? ' *' : ''}</td><td class="n">${fmt(it.q, 1)} ${f.piece ? esc(T.pieceU[f.piece]) : 'g'}${it.manual ? '' : ' ~'}</td><td class="n">${fmt(t.kcal)}</td><td class="n">${fmt(t.protein, 1)}</td></tr>` : ''; }).join('');
    const smart = a.smart && a.smart.text ? a.smart.text : '';
    return `<div class="rpt" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">
      <header><div><h1>${esc(T.reportTitle)}</h1><p>${esc(T.reportSub)}</p></div><div class="rd">${esc(a.date || '')}</div></header>
      <h2>${esc(T.patient)}</h2>
      <table class="kv">${row(T.name, esc(a.name || T.unnamed))}${row(T.age, a.age ? esc(a.age) + ' ' + esc(T.years) : '—')}${row(T.gender, esc(L.gender))}
        ${row(T.height, a.height ? esc(a.height) + ' cm' : '—')}${row(T.weight, a.weight ? esc(a.weight) + ' kg' : '—')}
        ${row(T.bmi, o.bmi === null ? '—' : `${fmt(o.bmi, 1)} kg/m² · ${esc(T.bmiCat[o.bmiCat])}`)}${row(T.hospital, esc(a.hospital || '—'))}${row(T.doctor, esc(a.doctor || '—'))}</table>
      <h2>${esc(T.secA)}</h2>
      <table class="kv">${row(T.step1, `<span class="req">25 kcal × ${fmt(Calc.num(a.weight), 1)} kg = <b>${fmt(o.bee, 1)} kcal</b></span>`)}
        ${row(T.step2, `${esc(L.activity)} · <b>${ff(o.af)}</b>`)}${row(T.step3, `${esc(L.injury)} · <b>${ff(o.inj)}</b>`)}
        ${o.basis === 'espen'
          ? row(T.step4, `${o.sheetTotal !== null ? `<span class="req"><s>${fmt(o.bee, 1)} × ${ff(o.af)} × ${ff(o.inj)} = ${fmt(o.sheetTotal)}</s></span><br>` : ''}${esc(T.espenL)}: <span class="req">${o.espen.kcalkg} kcal × ${fmt(Calc.num(a.weight), 1)} kg = <b>${fmt(o.total)} kcal/day</b></span>`)
          : row(T.step4, o.total === null ? '—' : `<span class="req">${fmt(o.bee, 1)} × ${ff(o.af)} × ${ff(o.inj)} = <b>${fmt(o.total)} kcal/day</b></span>`)}</table>
      <h2>${esc(T.secB)}</h2>
      <table class="kv">${row(T.stress, esc(L.level))}${row(T.pfactor, o.pf === null ? '—' : ff(o.pf))}
        ${row(T.protein, o.protein === null ? '—' : `${o.basis === 'espen' ? `${o.sheetProtein !== null ? `<s>${fmt(o.sheetProtein, 1)} g</s> · ` : ''}ESPEN: ` : ''}<span class="req">${ff(o.pf)} g/kg × ${fmt(Calc.num(a.weight), 1)} kg = <b>${fmt(o.protein, 1)} g/day</b></span>`)}</table>
      <h2>${esc(T.secC)}</h2>
      ${a.npo ? `<p class="flag">${esc(T.npo)}</p>` : ''}
      ${foods ? `<table class="rtab"><thead><tr><th>${esc(T.food)}</th><th class="n">${esc(T.amount)}</th><th class="n">kcal</th><th class="n">${esc(T.protein)} g</th></tr></thead><tbody>${foods}</tbody>
        <tfoot><tr><th>${esc(o.estimated ? T.estIntake : T.foodTotal)}</th><th></th><th class="n">${fmt(o.oralK)}</th><th class="n">${fmt(o.oralP, 1)}</th></tr></tfoot></table>
        ${o.estimated ? `<p class="small">~ ${esc(T.estNote)}</p>` : ''}` : ''}
      <table class="kv">${!foods && !a.npo ? row(T.intake, o.oralK === null ? '—' : fmt(o.oralK) + ' kcal' + (o.oralP !== null ? ` · ${fmt(o.oralP, 1)} g` : '')) : ''}
        ${o.enK || o.enP ? row(T.en, `${fmt(o.enK)} kcal · ${fmt(o.enP, 1)} g`) : ''}${o.pnK || o.pnP ? row(T.pn, `${fmt(o.pnK)} kcal · ${fmt(o.pnP, 1)} g`) : ''}
        ${row(T.totalIntake, o.intake === null ? '—' : `<b>${fmt(o.intake)} kcal</b>${o.intakeP !== null ? ` · ${fmt(o.intakeP, 1)} g` : ''}`)}
        ${row(T.balance, `<b>${bal}</b>`)}${o.proteinBalance !== null ? row(T.protein + ' · ' + T.balance, `${fmt(Math.abs(o.proteinBalance), 1)} g · ${esc(o.proteinBalance > 0 ? T.proteinGap : o.proteinBalance < 0 ? T.surplus : T.met)}`) : ''}</table>
      ${modData(a, T, lang).map((md) => `<h2>${esc(md.title)}</h2><table class="kv">${md.rows.map(([k, v]) => row(k, esc(v))).join('')}</table>${md.flags.map((f) => `<p class="flag">${esc(f)}</p>`).join('')}${md.plan ? `<h3>${esc(T.wmWeek)}</h3>${md.plan}` : ''}`).join('')}
      ${smart ? `<h2>${esc(T.smartNotes)}</h2><div class="rnote">${esc(smart)}</div>` : ''}
      ${o.missing.length ? `<p class="flag">${esc(T.missing)}: ${o.missing.map((m) => esc(T.miss[m])).join(', ')}</p>` : ''}
      <h2>${esc(T.reviewTitle)}</h2>
      <table class="kv">${row(T.reviewed, a.reviewed ? '✓ ' + esc(T.yes) : '✗ ' + esc(T.no))}${row(T.doctor, esc(a.doctor || '—'))}${row(T.signature, '<span class="sig"></span>')}</table>
      <footer>${esc(T.disclaimer)}<br>${esc(T.generatedOn)} ${esc(new Date().toLocaleString('en-GB'))}</footer>
    </div>`;
  }

  const CSS = `.rpt{background:#fff;color:#1b2a33;font:13px/1.45 Inter,"IBM Plex Sans Arabic",Arial,sans-serif;padding:28px 32px}
  .rpt header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #2f6f8f;padding-bottom:10px;margin-bottom:6px}
  .rpt h1{font-size:20px;margin:0;color:#2f6f8f}.rpt header p{margin:2px 0 0;color:#5d6f7a}.rpt .rd{font-weight:600;white-space:nowrap}
  .rpt h2{font-size:14px;color:#2f6f8f;margin:16px 0 6px;padding-bottom:3px;border-bottom:1px solid #dfe5ea}
  .rpt table{width:100%;border-collapse:collapse}.rpt .kv th{width:38%;text-align:start;font-weight:500;color:#5d6f7a;padding:4px 8px 4px 0;vertical-align:top}
  .rpt .kv td{padding:4px 0}.rpt .rtab th,.rpt .rtab td{border-bottom:1px solid #eef1f3;padding:4px 6px;text-align:start}.rpt .rtab thead th{background:#e3eff6;color:#2f6f8f}
  .rpt .rtab tfoot th{background:#e6efe8}.rpt .n{text-align:end!important;font-variant-numeric:tabular-nums;white-space:nowrap}
  .rpt .req{direction:ltr;unicode-bidi:isolate}.rpt b{color:#1b2a33}.rpt .small{font-size:11px;color:#5d6f7a;margin:4px 0}
  .rpt .rnote{white-space:pre-wrap;background:#f7f9fa;border:1px solid #dfe5ea;border-radius:8px;padding:10px 12px}
  .rpt .flag{background:#fff3e2;color:#a35a00;border-radius:6px;padding:6px 10px;margin:6px 0}
  .rpt .ptab{font-size:10.5px;margin-top:4px}.rpt .ptab th,.rpt .ptab td{border:1px solid #dfe5ea;padding:4px;vertical-align:top;text-align:start}.rpt .ptab thead th{background:#e3eff6;color:#2f6f8f}.rpt .ptab small{display:block;color:#5d6f7a}.rpt .ptab .sp{background:#eef6f0}.rpt .ptab .scroll{overflow:visible}.rpt h3{font-size:13px;margin:10px 0 4px;color:#2f6f8f}
  .rpt .sig{display:inline-block;width:220px;border-bottom:1px solid #1b2a33;height:24px}
  .rpt footer{margin-top:18px;padding-top:8px;border-top:1px solid #dfe5ea;font-size:11px;color:#5d6f7a}`;

  // Excel: one patient (key/value) and one row per patient for a day
  function rows(rec, T) {
    const a = rec.a, o = Calc.compute(a), L = labels(T, a);
    const ex = [
      [T.date, a.date || ''], [T.name, a.name || ''], [T.age, Calc.num(a.age)], [T.gender, L.gender], [T.height + ' (cm)', Calc.num(a.height)],
      [T.weight + ' (kg)', Calc.num(a.weight)], [T.bmi, o.bmi], [T.hospital, a.hospital || ''], [T.doctor, a.doctor || ''],
      [T.step1 + ' (kcal)', o.bee], [T.step2, L.activity], [T.step2 + ' ×', o.af], [T.step3, L.injury], [T.step3 + ' ×', o.inj],
      [T.step4 + ' (kcal/day)', o.total === null ? null : Calc.round(o.total, 0)], [T.stress, L.level], [T.pfactor, o.pf], [T.protein + ' (g/day)', o.protein],
      ['NPO', a.npo ? T.yes : T.no], [T.oral + ' (kcal)', o.oralK], [T.oral + ' (g)', o.oralP], [T.estimated, o.estimated ? T.yes : T.no],
      [T.en + ' (kcal)', o.enK], [T.en + ' (g)', o.enP], [T.pn + ' (kcal)', o.pnK], [T.pn + ' (g)', o.pnP],
      [T.totalIntake + ' (kcal)', o.intake], [T.totalIntake + ' (g)', o.intakeP],
      [T.balance + ' (kcal)', o.balance === null ? null : Calc.round(o.balance, 0)], [T.balance, o.balanceType ? (o.balanceType === 'deficit' ? T.deficit : o.balanceType === 'surplus' ? T.surplus : T.met) : ''],
      [T.proteinGap + ' (g)', o.proteinBalance], [T.smartNotes, (a.smart && a.smart.text) || ''], [T.reviewed, a.reviewed ? T.yes : T.no]
    ];
    for (const id of ['diabetes', 'oncology', 'weight']) {
      const md = modData(a, T, T === root.I18N?.ar ? 'ar' : 'en').find((x) => x.id === id);
      ex.push([Mods && Mods.SCHEMA ? (T === root.I18N?.ar ? Mods.SCHEMA[id].ar : Mods.SCHEMA[id].en) : id, md ? T.yes : T.no]);
      ex.push([(T === root.I18N?.ar ? Mods.SCHEMA[id].ar : Mods.SCHEMA[id].en) + ' · ' + T.results, md ? md.rows.map((x) => x.join(': ')).concat(md.flags).join(' | ') : '']);
    }
    return ex.map(([k, v]) => [k, v === undefined ? null : v]);
  }
  function foodRows(rec, T, lang) {
    const o = Calc.compute(rec.a);
    return [[T.food, T.amount, 'unit', 'kcal', T.protein + ' g', T.estimated]].concat((o.foods || []).map((it) => {
      const f = Calc.FOODS.find((x) => x.id === it.id), t = Calc.foodTotals([it]);
      return [lang === 'ar' ? f.ar : f.en, it.q, f.piece ? T.pieceU[f.piece] : 'g', t.kcal, t.protein, it.manual ? T.no : T.yes];
    }));
  }
  function dayTable(recs, T) {
    const head = rows({ a: {} }, T).map((r) => r[0]);
    return [head].concat(recs.map((r) => rows(r, T).map((x) => x[1])));
  }

  // Day statistics
  function stats(recs) {
    const s = { n: recs.length, types: { general: 0, diabetes: 0, oncology: 0, weight: 0 }, complete: 0, reviewed: 0, permanent: 0, hospital: {}, injury: {}, bands: { lt50: 0, lt75: 0, ge75: 0, npo: 0 }, findings: {}, reqSum: 0, reqN: 0, pctSum: 0, pctN: 0, deficitSum: 0, deficitN: 0 };
    for (const r of recs) {
      const a = r.a, o = Calc.compute(a);
      const ms = a.mods || {}; let any = false;
      for (const id of ['diabetes', 'oncology', 'weight']) if (ms[id] && ms[id].on) { s.types[id]++; any = true; }
      if (!any) s.types.general++;
      if (!o.missing.length) s.complete++;
      if (a.reviewed) s.reviewed++;
      if (r.permanent) s.permanent++;
      if (a.hospital) s.hospital[a.hospital] = (s.hospital[a.hospital] || 0) + 1;
      const inj = Calc.INJURY.find((x) => x.id === a.injury); if (inj) s.injury[inj.group] = (s.injury[inj.group] || 0) + 1;
      if (o.total) { s.reqSum += o.total; s.reqN++; }
      if (a.npo && !(o.enK || o.pnK)) s.bands.npo++;
      else if (o.total && o.intake !== null) { const p = o.intake / o.total; s.pctSum += p; s.pctN++; s.bands[p < 0.5 ? 'lt50' : p < 0.75 ? 'lt75' : 'ge75']++; }
      if (o.balance !== null && o.balance > 0) { s.deficitSum += o.balance; s.deficitN++; }
      for (const f of (a.smart && a.smart.f) || []) s.findings[f] = (s.findings[f] || 0) + 1;
    }
    s.avgReq = s.reqN ? Math.round(s.reqSum / s.reqN) : null;
    s.avgPct = s.pctN ? Math.round((s.pctSum / s.pctN) * 100) : null;
    s.avgDeficit = s.deficitN ? Math.round(s.deficitSum / s.deficitN) : null;
    return s;
  }

  // Weekly meal plan table: days are rows, times of day are columns
  function prodsNow() { try { return root.Products.merged(JSON.parse(localStorage.getItem('na.products') || 'null')); } catch (e) { return root.Products.merged(null); } }
  function planTable(r, lang, T) {
    const MP = root.MealPlan, ar = lang === 'ar', pl = r.plan; if (!pl || !MP) return '';
    const used = MP.SLOTS.filter((s) => pl.days.some((d) => d.slots.find((x) => x.id === s.id).kind));
    const SN = { b: T.mpB, s1: T.mpS, l: T.mpL, s2: T.mpS, d: T.mpD, s3: T.mpS };
    const P = root.Products, pn = r.prod ? (ar ? r.prod.ar : r.prod.name) : '';
    const prep = r.prod && P && P.prep ? P.prep(r.prod, 1, lang) : null;
    const cell = (x) => {
      if (!x.kind) return '<td class="e">—</td>';
      if (x.kind === 'supp') return `<td class="sp">${x.rep ? `<i>${esc(x.rep === 'meal' ? T.mpRepMeal : T.mpRepSnack)}</i><br>` : ''}<b>${esc(pn)}</b> 1 ${ar ? 'حصة' : 'serving'}${prep && prep.text ? `<br>${esc(prep.text)}` : prep && prep.missing.length ? `<br><i>${esc(T.prepMissing)}</i>` : ''}<small>${x.kcal ? fmt(x.kcal) + ' kcal' : ''}</small></td>`;
      return `<td${x.partial ? ' class="sp"' : ''}>${x.partial ? `<i>${esc(T.mpPartial)}</i><br><b>${esc(pn)}</b> 1 ${ar ? 'حصة' : 'serving'}${prep && prep.text ? ` (${esc(prep.text)})` : ''} +<br>` : ''}${x.name ? `<b>${esc(ar ? x.name.ar : x.name.en)}</b><br>` : ''}${esc(MP.slotText(x, lang))}<small>${fmt(x.kcal)} kcal · ${fmt(x.protein, 1)} g</small></td>`;
    };
    return `<div class="scroll"><table class="ptab"><thead><tr><th>${esc(T.mpDay)}</th>${used.map((s) => `<th>${esc(SN[s.id])}<br><small>${s.time}</small></th>`).join('')}<th>${esc(T.total)}</th></tr></thead>
      <tbody>${pl.days.map((d, i) => `<tr><th>${esc(T.mpDayN)} ${i + 1}</th>${used.map((s) => cell(d.slots.find((x) => x.id === s.id))).join('')}<td class="n"><b>${fmt(d.kcal)}</b> kcal<br>${fmt(d.protein, 1)} g</td></tr>`).join('')}</tbody>
      <tfoot><tr><th>${esc(T.mpAvg)}</th><td colspan="${used.length}"><small>${esc(T.wmTarget)}: ${fmt(r.target)} kcal · ${fmt(r.protein, 1)} g</small></td><td class="n"><b>${fmt(pl.avgKcal)}</b> kcal<br>${fmt(pl.avgProtein, 1)} g</td></tr></tfoot></table></div>`;
  }
  const api = { html, CSS, rows, foodRows, dayTable, stats, planTable };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Report = api;
})(typeof self !== 'undefined' ? self : this);
