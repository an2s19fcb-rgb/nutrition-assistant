/* Nutrition Assistant: UI. Depends on Calc, I18N, Store. */
{
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pref = {
    get(k, d) { try { const v = localStorage.getItem('na.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('na.' + k, v); } catch (e) {} }
  };
  const fmt = (n, d = 0) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  const localDate = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const ff = (f) => (f === null || f === undefined ? f : Number.isInteger(f) ? f.toFixed(1) : String(f));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const st = { lang: pref.get('lang', 'en'), theme: pref.get('theme', 'system'), view: 'assess', rec: null, q: '', filter: 'all', picker: false, fq: '', fg: 'all', adjOpen: false };
  let T = I18N[st.lang];
  let saveTimer = null, idleTimer = null, hiddenAt = 0;
  const IDLE_MS = 5 * 60 * 1000;

  /* ---------- helpers ---------- */
  function applyLang() {
    T = I18N[st.lang];
    document.documentElement.lang = st.lang;
    document.documentElement.dir = st.lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-t]').forEach((el) => { el.textContent = T[el.dataset.t]; });
  }
  function applyTheme() {
    if (st.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = st.theme;
  }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
  function ask(msg, yesLabel) {
    return new Promise((res) => {
      $('#dlgMsg').textContent = msg; $('#dlgYes').textContent = yesLabel || T.confirm; $('#dlgNo').textContent = T.cancel;
      $('#dlg').hidden = false;
      const done = (v) => { $('#dlg').hidden = true; $('#dlgYes').onclick = $('#dlgNo').onclick = null; res(v); };
      $('#dlgYes').onclick = () => done(true); $('#dlgNo').onclick = () => done(false);
    });
  }
  function timeLeft(rec) {
    if (rec.permanent || !rec.expiresAt) return '';
    const ms = Math.max(0, rec.expiresAt - Date.now());
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return `${h}${T.h} ${m}${T.m}`;
  }

  /* ---------- lock screen ---------- */
  function showLock(mode) {
    $('#main').hidden = true;
    const L = $('#lock'); L.hidden = false;
    const setup = mode === 'setup';
    L.innerHTML = `<form class="box" id="pinForm" autocomplete="off">
      <div class="brand" style="justify-content:center"><span>${esc(T.appName)}</span></div>
      <h1>${esc(setup ? T.setPin : T.enterPin)}</h1>
      ${setup ? `<p class="note">${esc(T.setPinNote)}</p>` : ''}
      <div class="inp"><input id="pin1" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" aria-label="${esc(T.enterPin)}" autofocus></div>
      ${setup ? `<div class="inp"><input id="pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" aria-label="${esc(T.confirmPin)}" placeholder="${esc(T.confirmPin)}"></div>` : ''}
      <p class="err" id="pinErr"></p>
      <button class="btn primary" type="submit">${esc(setup ? T.setPin : T.unlock)}</button>
      ${setup ? '' : `<button class="btn link" type="button" id="forgot">${esc(T.forgot)}</button>`}
      <div class="row" style="justify-content:center"><button type="button" class="chip" id="lockLang">${st.lang === 'en' ? 'العربية' : 'English'}</button></div>
    </form>`;
    $('#lockLang').onclick = () => { st.lang = st.lang === 'en' ? 'ar' : 'en'; pref.set('lang', st.lang); applyLang(); showLock(mode); };
    if (!setup) $('#forgot').onclick = async () => { if (await ask(T.wipeConfirm, T.wipe)) { await Store.wipe(); showLock('setup'); } };
    $('#pinForm').onsubmit = async (e) => {
      e.preventDefault();
      const p1 = $('#pin1').value.trim(), err = $('#pinErr');
      if (!/^\d{4,8}$/.test(p1)) { err.textContent = T.pinShort; return; }
      if (setup) {
        if (p1 !== $('#pin2').value.trim()) { err.textContent = T.pinMismatch; return; }
        await Store.setupPin(p1);
      } else if (!(await Store.unlock(p1))) { err.textContent = T.wrongPin; $('#pin1').value = ''; return; }
      if (!setup && !PIN_ON) await Store.convertToAuto();
      L.hidden = true; L.innerHTML = '';
      startMain();
    };
  }
  function lockNow() { flushSave(); Store.lock(); st.rec = null; showLock('unlock'); }
  const PIN_ON = false; // PIN is switched off for now (requested); lock screen remains for devices that set a PIN earlier
  function bumpIdle() { clearTimeout(idleTimer); if (PIN_ON && Store.unlocked) idleTimer = setTimeout(lockNow, IDLE_MS); }

  /* ---------- main ---------- */
  function startMain() {
    $('#main').hidden = false;
    applyLang();
    $('#banner').hidden = Store.persistent; $('#banner').textContent = T.noStorage;
    newAssessment(); go('assess'); bumpIdle();
  }
  function go(view) {
    st.view = view;
    $$('#tabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.view === (view === 'report' ? 'assess' : view) ? 'page' : 'false'));
    $('#resbar').hidden = view !== 'assess';
    if (view === 'assess') renderAssess(); else if (view === 'records') renderRecords(); else if (view === 'dash') renderDash(); else if (view === 'report') renderReport(); else if (view === 'products') renderProducts(); else renderSettings();
    window.scrollTo(0, 0);
  }

  function blankRec() {
    return { id: null, createdAt: null, permanent: false, a: { date: localDate(), hospital: ['KGH', 'AEH', 'SCC'].includes(pref.get('hospital', '')) ? pref.get('hospital', '') : '', npo: false, reviewed: false } };
  }
  function newAssessment() { flushSave(); st.rec = blankRec(); }

  /* ---------- assessment ---------- */
  const field = (k, label, type = 'text', unit = '', extra = '') => {
    const v = st.rec.a[k] ?? '';
    const inputmode = type === 'num' ? 'decimal' : '';
    return `<label class="f">${esc(label)}<span class="inp"><input data-k="${k}" ${type === 'num' ? `type="text" inputmode="${inputmode}"` : `type="${type}"`} value="${esc(v)}" ${extra}>${unit ? `<span class="u">${esc(unit)}</span>` : ''}</span></label>`;
  };
  const range = (from, to, step) => { const o = []; for (let v = from; v <= to; v += step) o.push(v); return o; };
  const sel = (k, label, opts, unit) => {
    const v = st.rec.a[k] ?? '';
    const all = v !== '' && !opts.map(String).includes(String(v)) ? [v, ...opts] : opts;
    return `<label class="f">${esc(label)}<span class="inp"><select data-k="${k}"><option value="">${esc(T.select)}</option>${all.map((o) => `<option value="${esc(o)}"${String(o) === String(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>${unit ? `<span class="u">${esc(unit)}</span>` : ''}</span></label>`;
  };
  const recentDoctors = () => { const seen = []; for (const r of Store.list()) { const d = (r.a.doctor || '').trim(); if (d && !seen.some((x) => x.toLowerCase() === d.toLowerCase())) seen.push(d); } return seen; };
  const chip = (k, v, label, factor) => `<button type="button" class="chip" data-ck="${k}" data-cv="${esc(v)}" aria-pressed="${String(st.rec.a[k]) === String(v)}">${esc(label)}${factor !== undefined ? ` <b>${ff(factor)}</b>` : ''}</button>`;

  function renderAssess() {
    const a = st.rec.a;
    const groups = ['none', 'infection', 'trauma', 'surgery', 'burns'];
    $('#view').innerHTML = `
      <div class="status"><div class="row" id="stChips"></div><span class="savest" id="saveSt"></span></div>
      <div id="alerts"></div>
      <section class="card">
        <h2>${esc(T.patient)}</h2>
        <div class="grid">
          <div class="full">${field('name', T.name, 'text', '', 'autocomplete="off"')}</div>
          ${sel('age', T.age, range(16, 90, 1), T.years)}
          <div class="f"><span class="note" style="margin:0">${esc(T.gender)}</span><div class="seg">${chip('gender', 'm', T.male)}${chip('gender', 'f', T.female)}</div></div>
          ${sel('height', T.height, range(130, 210, 5), 'cm')}
          ${sel('weight', T.weight, range(30, 200, 5), 'kg')}
          <div class="f"><span class="note" style="margin:0">${esc(T.hospital)}</span><div class="seg">${T.hospitals.map((h) => chip('hospital', h, h)).join('')}</div></div>
          ${field('date', T.date, 'date')}
          <div class="full">${field('doctor', T.doctor, 'text', '', 'autocomplete="off" list="docList"')}
            <datalist id="docList">${recentDoctors().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
            <div class="seg" id="docChips" style="margin-top:8px">${recentDoctors().slice(0, 6).map((d) => `<button type="button" class="chip sm" data-doc="${esc(d)}">${esc(d)}</button>`).join('')}</div></div>
        </div>
        <div class="bmi" id="bmiBox"></div>
      </section>

      <section class="card">
        <h2>${esc(T.secA)}</h2>
        <div class="step" style="border:0;margin:0;padding:0"><h3><span class="n">1</span>${esc(T.step1)}</h3><p class="note">${esc(T.step1Note)}</p><div class="eq" id="eqBee"></div></div>
        <div class="step"><h3><span class="n">2</span>${esc(T.step2)}</h3><div class="seg">${Calc.ACTIVITY.map((x) => chip('activity', x.id, T[x.id], x.factor)).join('')}</div></div>
        <div class="step"><h3><span class="n">3</span>${esc(T.step3)}</h3>
          <div class="inj">${groups.map((g) => `<div class="g"><span class="gl">${esc(T.grp[g])}</span><div class="seg">${Calc.INJURY.filter((x) => x.group === g).map((x) => chip('injury', x.id, T.inj[x.id], x.factor)).join('')}</div></div>`).join('')}</div></div>
        <div class="step"><h3><span class="n">4</span>${esc(T.step4)}</h3><div class="eq big" id="eqTotal"></div></div>
      </section>

      <section class="card">
        <h2>${esc(T.secB)}</h2>
        <p class="note">${esc(T.stress)}</p>
        <div class="seg">${Calc.PROTEIN.map((p) => chip('proteinLevel', p.id, T.lvl[p.id] + ' ' + (p.min === p.max ? p.min.toFixed(1) : p.min.toFixed(1) + '–' + p.max.toFixed(1)))).join('')}</div>
        <div id="pfBox"></div>
        <div class="eq big" id="eqProt"></div>
      </section>

      <section class="card">
        <h2>${esc(T.secC)}</h2>
        <label class="check"><input type="checkbox" data-k="npo" ${a.npo ? 'checked' : ''}><span>${esc(T.npo)}</span></label>
        <div id="oralBox"></div>
        <details class="more" ${a.enKcal || a.pnKcal || a.enProtein || a.pnProtein ? 'open' : ''}><summary>${esc(T.enpn)}</summary>
          <div class="grid">${field('enKcal', T.en, 'num', 'kcal')}${field('enProtein', T.en, 'num', 'g')}${field('pnKcal', T.pn, 'num', 'kcal')}${field('pnProtein', T.pn, 'num', 'g')}</div>
        </details>
        <div class="step"><h3>${esc(T.balance)}</h3><div class="eq big" id="eqBal"></div></div>
      </section>

      <section class="card" id="smartCard"></section>
      <div id="modsWrap"></div>
      <section class="card">
        <label class="check"><input type="checkbox" data-k="reviewed" ${a.reviewed ? 'checked' : ''}><span>${esc(T.reviewed)}</span></label>
        <p class="disc">${esc(T.disclaimer)}</p>
      </section>`;
    renderPf(); renderOral(); renderSmart(); renderMods(); update(false);
    $$('[data-doc]').forEach((b) => (b.onclick = () => { st.rec.a.doctor = b.dataset.doc; $('[data-k=doctor]').value = b.dataset.doc; update(); }));
  }

  /* ---------- optional modules ---------- */
  const L_ = (x) => (st.lang === 'ar' ? x.ar : x.en);
  const MODS = ['diabetes', 'oncology', 'weight'];
  function mods() { const a = st.rec.a; a.mods = a.mods || {}; return a.mods; }
  function modField(id, f, m) {
    if (f.female && st.rec.a.gender !== 'f') return '';
    if (f.when && !f.when(m)) return '';
    if (f.t === 'auto') { const a = st.rec.a, o = Calc.compute(a); return `<div class="f"><span class="note" style="margin:0">${esc(L_(f))}</span><div class="fres" style="margin:4px 0 0"><b><bdi dir="ltr">${a.weight ? esc(a.weight) + ' kg' : '—'}</bdi></b><span class="pill blue">BMI ${o.bmi === null ? '—' : fmt(o.bmi, 1)}</span></div><small class="note">${esc(T.wmAutoW)}</small></div>`; }
    const key = `${id}.${f.k}`, v = m[f.k], lab = esc(L_(f)), unit = f.unit ? `<span class="u">${esc(L_(f.unit))}</span>` : '';
    if (f.t === 'one' || f.t === 'many') {
      const on = (x) => (f.t === 'many' ? (v || []).includes(x) : v === x);
      return `<div class="f full"><span class="note" style="margin:0">${lab}</span><div class="seg">${f.opts.map((o) => `<button type="button" class="chip sm" data-mk="${key}" data-mv="${esc(o.id)}" data-many="${f.t === 'many' ? 1 : ''}" aria-pressed="${on(o.id)}">${esc(L_(o))}</button>`).join('')}</div></div>`;
    }
    if (f.t === 'sel') return `<label class="f">${lab}<span class="inp"><select data-mk="${key}"><option value="">${esc(T.select)}</option>${f.opts.map((o) => `<option value="${o}"${String(o) === String(v ?? '') ? ' selected' : ''}>${o}</option>`).join('')}</select>${unit}</span></label>`;
    if (f.t === 'num') return `<label class="f">${lab}<span class="inp"><input data-mk="${key}" inputmode="decimal" value="${esc(v ?? '')}">${unit}</span></label>`;
    if (f.t === 'date') return `<label class="f">${lab}<span class="inp"><input type="date" data-mk="${key}" value="${esc(v ?? '')}"></span></label>`;
    return `<label class="f full">${lab}<span class="inp"><input data-mk="${key}" value="${esc(v ?? '')}"></span></label>`;
  }
  function renderMods() {
    const wrap = $('#modsWrap'); if (!wrap) return; const M = mods();
    wrap.innerHTML = `<section class="card"><h2>${esc(T.modules)}</h2><p class="note">${esc(T.modulesNote)}</p>
      <div class="seg">${MODS.map((id) => `<button type="button" class="chip" data-modon="${id}" aria-pressed="${!!(M[id] && M[id].on)}">${esc(L_(Mods.SCHEMA[id]))}</button>`).join('')}</div></section>
      ${MODS.filter((id) => M[id] && M[id].on).map((id) => modCard(id)).join('')}`;
    refreshMods(Calc.compute(st.rec.a));
  }
  function modCard(id) {
    const m = mods()[id], S = Mods.SCHEMA[id];
    let extra = '';
    if (id === 'weight') {
      const sv = m.suppN ?? '';
      extra = `<div id="wmProd"></div>
        <details class="more" ${m.adjKcal || m.pf || (m.suppN !== undefined && m.suppN !== '') ? 'open' : ''}><summary>${esc(T.wmAdjust)}</summary><div class="grid">
          <label class="f">${esc(T.wmAdj)}<span class="inp"><input data-mk="weight.adjKcal" inputmode="decimal" value="${esc(m.adjKcal ?? '')}"><span class="u">kcal</span></span></label>
          <label class="f">${esc(T.wmPf)}<span class="inp"><select data-mk="weight.pf"><option value="">${esc(T.auto)}</option>${[0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0].map((x) => `<option value="${x}"${String(x) === String(m.pf ?? '') ? ' selected' : ''}>${x}</option>`).join('')}</select><span class="u">g/kg</span></span></label>
          <label class="f">${esc(T.wmSuppN)}<span class="inp"><select data-mk="weight.suppN"><option value="">${esc(T.auto)}</option>${[0, 1, 2, 3].map((x) => `<option value="${x}"${String(x) === String(sv) ? ' selected' : ''}>${x}</option>`).join('')}</select></span></label></div></details>
        <label class="check"><input type="checkbox" data-mk="weight.approved" ${m.approved ? 'checked' : ''}><span>${esc(T.wmApprove)}</span></label>
        <div id="wmOv"></div>
        <div class="step"><h3>${esc(T.wmWeek)}</h3><div id="wmPlan"></div></div>
        <details class="more" ${(m.log || []).length ? 'open' : ''}><summary>${esc(T.wmLog)}</summary>
          <div class="row"><span class="inp" style="flex:1"><input type="date" id="wlDate" value="${localDate()}"></span><span class="inp" style="width:7.5em"><input id="wlW" inputmode="decimal" placeholder="kg" value="${esc(st.rec.a.weight || '')}"><span class="u">kg</span></span><button type="button" class="btn sm primary" id="wlAdd">${esc(T.wmAddW)}</button></div>
          <div id="wlBox"></div></details>`;
    }
    const res = `<div class="step"><h3>${esc(T.results)}</h3><div id="modres-${id}"></div></div>`;
    return `<section class="card mod" id="mod-${id}"><h2>${esc(L_(S))}</h2><div class="grid">${S.fields.map((f) => modField(id, f, m)).join('')}</div>${id === 'weight' ? res + extra : extra + res}</section>`;
  }
  const flagHtml = (fl) => fl.map((f) => `<div class="${f.lvl === 'info' ? 'info' : 'alert'}${f.lvl === 'alert' ? ' strong' : ''}">${esc(L_(f))}</div>`).join('');
  function modCtx() { const a = st.rec.a, M = mods(); const onc = M.oncology && M.oncology.on ? Mods.oncology(M.oncology, a, Calc.compute(a)) : null; return { findings: (a.smart && a.smart.f) || [], oncologyRisk: !!onc, products: prodList() }; }
  function refreshMods(o) {
    const a = st.rec.a, M = mods(); if (!$('#modsWrap')) return;
    const kv = (k, v) => `<div class="kvr"><span>${esc(k)}</span><b>${v}</b></div>`;
    if (M.diabetes && M.diabetes.on && $('#modres-diabetes')) { const fl = Mods.diabetes(M.diabetes, a); $('#modres-diabetes').innerHTML = fl.length ? flagHtml(fl) : '<p class="note">—</p>'; }
    if (M.oncology && M.oncology.on && $('#modres-oncology')) {
      const r = Mods.oncology(M.oncology, a, o);
      $('#modres-oncology').innerHTML = (r.lossPct !== null ? kv(T.lossPctL, `<bdi dir="ltr">${fmt(r.lossPct, 1)}%</bdi>`) : '') + flagHtml(r.flags);
    }
    if (M.weight && M.weight.on && $('#modres-weight')) {
      const m = M.weight; let r = Mods.weight(m, a, o, modCtx());
      // approval covers the exact targets approved; any change makes them proposed again
      const key = `${r.target}|${r.protein}`;
      if (m.approved && m.approvedKey !== key) { if (m.approvedKey === undefined) m.approvedKey = key; else { m.approved = false; const cb = $('[data-mk="weight.approved"]'); if (cb) cb.checked = false; r = Mods.weight(m, a, o, modCtx()); } }
      const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x), 1);
      // suggested plan from BMI / weight history
      $$('[data-mk="weight.goal"]').forEach((b) => { b.classList.toggle('sugg', b.dataset.mv === r.suggest); b.dataset.why = b.dataset.mv === r.suggest ? 'data' : ''; });
      $('#modres-weight').innerHTML = [
        r.eer !== null ? kv(T.wmEer, `<bdi dir="ltr">${fmt(r.bmr, 1)} × ${r.pal} = ${fmt(r.eer)} kcal</bdi>`) : '',
        r.adj !== null && r.adj !== 0 ? kv(T.wmAdjL, `<bdi dir="ltr">${sign(r.adj)} kcal</bdi>`) : '',
        r.target !== null ? `<div class="fres"><span>${esc(T.wmTarget)} · <span class="pill ${m.approved ? '' : 'warn'}">${esc(m.approved ? T.approvedS : T.proposed)}</span></span><b><bdi dir="ltr">${fmt(r.target)} kcal</bdi>${r.protein !== null ? ` · <bdi dir="ltr">${fmt(r.protein, 1)} g</bdi>` : ''}</b></div>` : '',
        r.protein !== null ? `<p class="note">${esc(T.wmProtein)}: <bdi dir="ltr">${r.pf} g/kg × ${fmt(r.refW, 1)} kg${r.refW !== r.curW ? ' (BMI 25)' : ''}</bdi></p>` : '',
        flagHtml(r.flags)].join('');
      const wp = $('#wmProd');
      if (wp) {
        const prods = prodList(), pname = (p) => (p ? (st.lang === 'ar' ? p.ar : p.name) : ''), cur = m.prod || 'auto';
        wp.innerHTML = m.goal && !r.blocked ? `<p class="note">${esc(T.smProd)}${r.prod && r.servings ? ` · <b>${r.servings} ${esc(T.wmPerDay)}</b>` : ''}</p><div class="seg">
          <button type="button" class="chip sm" data-wprod="auto" aria-pressed="${cur === 'auto'}">${esc(T.smAuto)} · ${esc(pname(prods.find((p) => p.id === r.prodAuto)))}</button>
          ${prods.map((p) => `<button type="button" class="chip sm" data-wprod="${p.id}" aria-pressed="${cur === p.id}">${esc(pname(p))}</button>`).join('')}</div>` : '';
      }
      renderPlan(r);
      const ov = $('#wmOv');
      if (ov) ov.innerHTML = m.goal === 'loss' && (r.blocked || m.override) ? `<label class="check"><input type="checkbox" data-mk="weight.override" ${m.override ? 'checked' : ''}><span>${esc(T.wmOverride)}</span></label>${m.override ? `<label class="f">${esc(T.wmOverrideWhy)}<span class="inp"><input data-mk="weight.overrideWhy" value="${esc(m.overrideWhy || '')}"></span></label>` : ''}` : '';
      renderLog(r, m);
    }
  }
  function renderPlan(r) {
    const box = $('#wmPlan'); if (!box) return;
    if (st.rec.a.npo) { box.innerHTML = `<p class="note">${esc(T.wmNpo)}</p>`; return; }
    if (!r.plan) { box.innerHTML = `<p class="note">${esc(r.blocked ? T.wmBlockedPlan : T.wmNoPlan)}</p>`; return; }
    box.innerHTML = Report.planTable(r, st.lang, T) + `<p class="note">${esc(T.wmPlanNote)}</p>`;
  }
  function renderLog(r, m) {
    const box = $('#wlBox'); if (!box) return;
    if (!r.log.length) { box.innerHTML = `<p class="note">${esc(T.wmNoLog)}</p>`; return; }
    box.innerHTML = `<div class="fig" id="wlFig" style="min-height:200px"><svg id="wlSvg"></svg></div>
      <div class="kvr"><span>${esc(T.wmInitial)}</span><b><bdi dir="ltr">${fmt(r.first, 1)} kg${r.firstBmi ? ' · BMI ' + fmt(r.firstBmi, 1) : ''}</bdi></b></div>
      <div class="kvr"><span>${esc(T.wmLatest)}</span><b><bdi dir="ltr">${fmt(r.last, 1)} kg${r.lastBmi ? ' · BMI ' + fmt(r.lastBmi, 1) : ''}</bdi></b></div>
      <div class="kvr"><span>${esc(T.wmChange)}</span><b><bdi dir="ltr">${r.change > 0 ? '+' : ''}${fmt(r.change, 1)} kg</bdi></b></div>
      ${r.progress !== undefined ? `<div class="kvr"><span>${esc(T.wmProgress)}</span><b>${r.progress}%</b></div>` : ''}
      <div class="flist">${r.log.map((x) => `<div class="row between logr"><span>${esc(x.date)}</span><b><bdi dir="ltr">${fmt(x.w, 1)} kg</bdi></b><button type="button" class="x" data-wldel="${esc(x.date)}|${esc(x.w)}">×</button></div>`).join('')}</div>`;
    drawLog(r, null);
  }
  function drawLog(r, target) {
    const s = $('#wlSvg'); if (!s) return;
    const W = s.clientWidth || 320, H = s.clientHeight || 200, p = { l: 40, r: 12, t: 12, b: 26 };
    const ws = r.log.map((x) => Calc.num(x.w)).concat(target !== null ? [target] : []);
    let lo = Math.min(...ws), hi = Math.max(...ws); if (hi - lo < 4) { lo -= 2; hi += 2; }
    const t0 = new Date(r.log[0].date).getTime(), t1 = new Date(r.log[r.log.length - 1].date).getTime(), span = t1 - t0 || 1;
    const X = (d) => p.l + ((new Date(d).getTime() - t0) / span) * (W - p.l - p.r) || p.l, Y = (w) => p.t + (1 - (w - lo) / (hi - lo)) * (H - p.t - p.b);
    const pts = r.log.map((x) => [r.log.length === 1 ? W / 2 : X(x.date), Y(Calc.num(x.w))]);
    const ticks = [lo, (lo + hi) / 2, hi];
    s.innerHTML = `${ticks.map((v) => `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${p.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${Math.round(v)}</text>`).join('')}
      ${target !== null ? `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(target)}" y2="${Y(target)}" stroke="var(--sage)" stroke-dasharray="5 4" stroke-width="1.5"/>` : ''}
      <polyline points="${pts.map((q) => q.join(',')).join(' ')}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round"/>
      ${pts.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="var(--blue)"/>`).join('')}
      <text x="${p.l}" y="${H - 6}" font-size="11" fill="var(--mute)">${esc(r.log[0].date)}</text>${r.log.length > 1 ? `<text x="${W - p.r}" y="${H - 6}" font-size="11" text-anchor="end" fill="var(--mute)">${esc(r.log[r.log.length - 1].date)}</text>` : ''}`;
  }
  // module events
  document.addEventListener('click', (e) => {
    if (!st.rec || st.view !== 'assess') return;
    const on = e.target.closest('[data-modon]');
    if (on) { const M = mods(), id = on.dataset.modon; M[id] = M[id] || {}; M[id].on = !M[id].on; renderMods(); update(); return; }
    const c = e.target.closest('[data-mk][data-mv]');
    if (c) {
      const [id, k] = c.dataset.mk.split('.'), m = mods()[id], v = c.dataset.mv;
      if (c.dataset.many) { const arr = m[k] || []; const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); m[k] = arr; }
      else m[k] = m[k] === v ? '' : v;
      const card = $('#mod-' + id); if (card) { card.outerHTML = modCard(id); }
      update(); return;
    }
    const wpb = e.target.closest('[data-wprod]');
    if (wpb) { mods().weight.prod = wpb.dataset.wprod; update(); return; }
    if (e.target.id === 'wlAdd') {
      const w = Calc.num($('#wlW').value), d = $('#wlDate').value; if (w === null || !d) return;
      const m = mods().weight; m.log = (m.log || []).filter((x) => x.date !== d).concat([{ date: d, w }]); update(); return;
    }
    const del = e.target.closest('[data-wldel]');
    if (del) { const [d, w] = del.dataset.wldel.split('|'); const m = mods().weight; m.log = (m.log || []).filter((x) => !(x.date === d && String(x.w) === w)); update(); }
  });
  const onModInput = (e) => {
    const el = e.target.closest && e.target.closest('input[data-mk],select[data-mk]'); if (!el || !st.rec) return;
    const [id, k] = el.dataset.mk.split('.'), m = mods()[id];
    m[k] = el.type === 'checkbox' ? el.checked : el.value;
    if (id === 'weight' && k === 'approved') { const a = st.rec.a, r = Mods.weight(m, a, Calc.compute(a), modCtx()); m.approvedKey = el.checked ? `${r.target}|${r.protein}` : undefined; }
    if (el.tagName === 'SELECT' && Mods.SCHEMA[id].fields.some((f) => f.when)) { const card = $('#mod-' + id); if (card && k !== 'pf' && k !== 'suppN') card.outerHTML = modCard(id); }
    if (el.type === 'checkbox' && k === 'override') { update(); return; }
    update();
  };
  document.addEventListener('input', (e) => { if (e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') onModInput(e); });
  document.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') onModInput(e); });
  window.addEventListener('resize', () => { const m = st.rec && st.rec.a.mods && st.rec.a.mods.weight; if (m && m.on && $('#wlSvg')) refreshMods(Calc.compute(st.rec.a)); });

  /* ---------- smart notes ---------- */
  const history = () => Store.list().filter((r) => !st.rec || r.id !== st.rec.id);
  function sm() {
    const a = st.rec.a;
    if (!a.smart) a.smart = { f: [], off: {}, extra: {}, text: a.notes || '', edited: !!a.notes };
    return a.smart;
  }
  function renderSmart() {
    const box = $('#smartCard'); if (!box) return; const S = sm();
    box.innerHTML = `<h2>${esc(T.smartNotes)}</h2><p class="note">${esc(T.smHint)}</p>
      <div class="seg" id="smF">${Smart.FINDINGS.map((f) => `<button type="button" class="chip" data-sf="${f.id}" aria-pressed="${S.f.includes(f.id)}">${esc(st.lang === 'ar' ? f.ar : f.en)}</button>`).join('')}</div>
      <p class="note" id="smSrc"></p>
      <div id="smProd"></div>
      <div class="step"><div class="inp"><textarea id="smText" rows="14"></textarea></div>
        <div class="row between" style="margin-top:8px"><span class="note" id="smEd"></span><button type="button" class="btn sm" id="smRegen">${esc(T.regen)}</button></div></div>`;
    box.onclick = (e) => {
      const f = e.target.closest('[data-sf]'), pr = e.target.closest('[data-sp]');
      if (f) {
        const id = f.dataset.sf, i = S.f.indexOf(id);
        if (i >= 0) S.f.splice(i, 1); else S.f.push(id);
        f.setAttribute('aria-pressed', String(i < 0)); update();
      } else if (pr) { S.prod = pr.dataset.sp; update(); }
      else if (e.target.id === 'smRegen') { S.edited = false; update(); }
    };
    box.oninput = (e) => { if (e.target.id === 'smText') { S.text = e.target.value; S.edited = true; $('#smEd').textContent = T.editedNote; scheduleSave(); } };
  }
  function refreshSmart(o) {
    const S = sm(); if (!$('#smartCard')) return;
    const a = st.rec.a, sug = Smart.suggest(a, o, history());
    $$('#smF [data-sf]').forEach((b) => { const why = sug.map[b.dataset.sf]; b.classList.toggle('sugg', !!why); b.dataset.why = why || ''; });
    const kinds = new Set(Object.values(sug.map));
    $('#smSrc').innerHTML = [kinds.has('data') ? `<span class="dot"></span> ${esc(T.sugData)}` : '', kinds.has('history') ? `<span class="dot h"></span> ${esc(T.sugHist)} (${sug.similarCount})` : ''].filter(Boolean).join(' · ');
    const wctx = !a.npo ? Smart.weightCtx(a, o) : null;
    const pl = a.npo ? Smart.liquid(S, o, a) : S.f.length && !wctx ? Smart.plan(S, o, a) : null, auto = Smart.autoProduct(Smart.disease(a)), cur = S.prod || 'auto';
    const prods = prodList(), pname = (p) => (p ? (st.lang === 'ar' ? p.ar : p.name) : '');
    $('#smProd').innerHTML = wctx ? `<p class="note">${esc(T.smWeightMode)}</p>` : pl && pl.prod && !(a.npo && a.npoRoute === 'none') ? `<p class="note">${esc(T.smProd)}</p><div class="seg">
      <button type="button" class="chip sm" data-sp="auto" aria-pressed="${cur === 'auto'}">${esc(T.smAuto)} · ${esc(pname(prods.find((p) => p.id === auto)))}</button>
      ${prods.map((p) => `<button type="button" class="chip sm" data-sp="${p.id}" aria-pressed="${cur === p.id}">${esc(pname(p))}</button>`).join('')}</div>` : '';
    if (!S.edited) S.text = Smart.compose(S, o, st.lang, a.date, a);
    const ta = $('#smText'); if (ta && document.activeElement !== ta) ta.value = S.text; if (ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 4 + 'px'; }
    $('#smEd').textContent = S.edited ? T.editedNote : '';
  }

  /* ---------- food intake calculator (sheet food table) ---------- */
  const foodName = (f) => (st.lang === 'ar' ? f.ar : f.en);
  const qtyOpts = (f) => (f.piece ? range(1, 12, 1).map((x) => x / 2) : [5, 10, 15, 20, ...range(25, 1000, 25)]);
  function renderOral() {
    const a = st.rec.a, box = $('#oralBox'); if (!box) return;
    if (a.npo) { box.innerHTML = `<p class="note">${esc(T.npoRoute)}</p><div class="seg">${chip('npoRoute', 'oral', T.npoOral)}${chip('npoRoute', 'ng', T.npoNg)}${chip('npoRoute', 'none', T.npoNone)}</div>`; return; }
    a.foods = a.foods || [];
    const groups = ['all', ...Calc.FOOD_GROUPS];
    box.innerHTML = `<h3 class="sub">${esc(T.foodCalc)}</h3>
      <div id="foodSel" class="seg"></div>
      <div id="foodRes"></div>
      ${st.picker ? `<div class="picker">
          <div class="inp"><input id="fq" type="search" placeholder="${esc(T.searchFood)}" value="${esc(st.fq)}"></div>
          <div class="seg scrollx">${groups.map((g) => `<button type="button" class="chip sm" data-fg="${g}" aria-pressed="${st.fg === g}">${esc(T.fg[g])}</button>`).join('')}</div>
          <div class="fpick" id="fpick"></div>
          <p class="note">${esc(T.tapToggle)} · * ${esc(T.hbv)}</p>
          <button type="button" class="btn primary" id="fdone">${esc(T.closeFoods)}</button></div>`
        : `<button type="button" class="btn sage" id="fopen">+ ${esc(T.addFood)}</button>`}
      <details class="more" id="adjBox" ${st.adjOpen ? 'open' : ''}><summary>${esc(T.adjust)}</summary><div class="flist" id="foodAdj"></div></details>
      <div id="manualBox"></div>`;
    const fo = $('#fopen'); if (fo) fo.onclick = () => { st.picker = true; renderOral(); };
    const fd = $('#fdone'); if (fd) fd.onclick = () => { st.picker = false; st.fq = ''; renderOral(); };
    const fqi = $('#fq'); if (fqi) fqi.oninput = (e) => { st.fq = e.target.value; refreshOral(); };
    $$('[data-fg]', box).forEach((b) => (b.onclick = () => { st.fg = b.dataset.fg; $$('[data-fg]', box).forEach((x) => x.setAttribute('aria-pressed', x === b)); refreshOral(); }));
    $('#adjBox').ontoggle = (e) => { st.adjOpen = e.target.open; };
    box.onclick = (e) => {
      const add = e.target.closest('[data-fadd]'), rm = e.target.closest('[data-frm]'), rs = e.target.closest('[data-frs]');
      if (add) {
        const id = add.dataset.fadd, i = a.foods.findIndex((x) => x.id === id);
        if (i >= 0) a.foods.splice(i, 1); else a.foods.push({ id });
      } else if (rm) a.foods.splice(+rm.dataset.frm, 1);
      else if (rs) a.foods[+rs.dataset.frs].manual = false;
      else return;
      update();
    };
    box.onchange = (e) => { const q = e.target.closest('[data-fq]'); if (!q) return; Object.assign(a.foods[+q.dataset.fq], { q: Number(q.value), manual: true }); update(); };
    refreshOral();
  }
  // refresh the dynamic parts without rebuilding inputs
  function refreshOral() {
    const a = st.rec.a; if (!$('#foodSel') || a.npo) return;
    const ft = Calc.foodTotals(a.foods);
    $('#foodSel').innerHTML = a.foods.map((it, i) => { const f = Calc.FOODS.find((x) => x.id === it.id); return f ? `<button type="button" class="chip sm sel" data-frm="${i}">${esc(foodName(f))} <span aria-hidden="true">×</span></button>` : ''; }).join('');
    const est = a.foods.some((x) => !x.manual);
    $('#foodRes').innerHTML = a.foods.length ? `<div class="fres"><span>${esc(est ? T.estIntake : T.foodTotal)}</span><b><bdi dir="ltr">${fmt(ft.kcal)} kcal</bdi> · <bdi dir="ltr">${fmt(ft.protein, 1)} g</bdi> <small>${esc(T.protein)}</small></b></div>` : '';
    const pick = $('#fpick');
    if (pick) {
      const q = st.fq.trim().toLowerCase();
      pick.innerHTML = Calc.FOODS.filter((f) => (st.fg === 'all' || f.group === st.fg) && (!q || f.en.toLowerCase().includes(q) || f.ar.includes(q)))
        .map((f) => `<button type="button" class="fopt" data-fadd="${f.id}" aria-pressed="${a.foods.some((x) => x.id === f.id)}"><span>${esc(foodName(f))}${f.hbv ? ' <span class="hbv">*</span>' : ''}</span><small><bdi dir="ltr">${f.kcal} kcal · ${f.protein} g</bdi> ${esc(f.piece ? T.perPiece : T.per100)}</small></button>`).join('');
    }
    $('#adjBox').hidden = !a.foods.length;
    $('#foodAdj').innerHTML = a.foods.map((it, i) => {
      const f = Calc.FOODS.find((x) => x.id === it.id); if (!f) return '';
      const r = Calc.foodTotals([it]);
      return `<div class="frow"><div class="fn">${esc(foodName(f))}${it.manual ? ` <button type="button" class="link sm" data-frs="${i}">${esc(T.useEstimate)}</button>` : ` <span class="pill">${esc(T.auto)}</span>`}</div>
        <span class="inp q"><select data-fq="${i}" aria-label="${esc(foodName(f))}">${qtyOpts(f).map((q) => `<option value="${q}"${Number(it.q) === q ? ' selected' : ''}>${q}</option>`).join('')}</select><span class="u">${f.piece ? esc(T.pieceU[f.piece]) : 'g'}</span></span>
        <span class="fk"><bdi dir="ltr">${fmt(r.kcal)} kcal</bdi><br><small><bdi dir="ltr">${fmt(r.protein, 1)} g</bdi></small></span>
        <button type="button" class="x" data-frm="${i}" aria-label="${esc(T.remove)}">×</button></div>`;
    }).join('');
    const mb = $('#manualBox');
    if (a.foods.length) mb.innerHTML = '';
    else if (!mb.innerHTML) mb.innerHTML = `<p class="note" style="margin-top:14px">${esc(T.manualIntake)}</p><div class="grid">${field('intakeKcal', T.intake, 'num', 'kcal')}${field('intakeProtein', T.intakeP, 'num', 'g')}</div>`;
  }

  function renderPf() {
    const lvl = st.rec.a.proteinLevel, box = $('#pfBox');
    if (!lvl) { box.innerHTML = ''; return; }
    const steps = Calc.proteinSteps(lvl);
    box.innerHTML = `<p class="note" style="margin-top:12px">${esc(T.pfactor)}</p><div class="seg">${steps.map((f) => chip('proteinFactor', f, f.toFixed(1))).join('')}</div>`;
  }

  function update(save = true) {
    const a = st.rec.a, o = Calc.compute(a);
    if (a.foods) { a.foods = o.foods; a.intakeEstimated = o.estimated; }
    refreshOral();
    st.rec.r = { total: o.total, protein: o.protein, balance: o.balance, bmi: o.bmi };
    // BMI
    $('#bmiBox').innerHTML = o.bmi === null ? `<span class="pill blue">${esc(T.bmi)}: —</span>`
      : `<span class="pill blue">${esc(T.bmi)}: ${fmt(o.bmi, 1)} kg/m²</span><span class="pill ${o.bmiCat === 'normal' ? '' : 'warn'}">${esc(T.bmiCat[o.bmiCat])}</span>`;
    const pend = (el, txt) => { el.classList.add('pending'); el.textContent = txt; };
    const eq = (el, html) => { el.classList.remove('pending'); el.innerHTML = html; };
    // Step 1
    o.bee === null ? pend($('#eqBee'), `25 kcal × — kg`) : eq($('#eqBee'), `25 kcal × ${fmt(Calc.num(a.weight), 2)} kg = <strong>${fmt(o.bee, 1)} kcal</strong>`);
    // Step 4
    if (o.basis === 'espen') {
      const W = fmt(Calc.num(a.weight), 2), sh = o.sheetTotal !== null ? `<s>${fmt(o.bee, 1)} × ${ff(o.af)} × ${ff(o.inj)} = ${fmt(o.sheetTotal)}</s><br>` : '';
      eq($('#eqTotal'), `${sh}<div dir="auto" class="eqlab">${esc(T.espenL)}</div>${o.espen.kcalkg} kcal × ${W} kg = <strong>${fmt(o.total)} kcal/day</strong>`);
      eq($('#eqProt'), `${o.sheetProtein !== null ? `<s>${fmt(o.sheetProtein, 1)} g</s><br>` : ''}<div dir="auto" class="eqlab">${esc(T.espenL)}</div>${o.pf.toFixed(1)} g/kg × ${W} kg = <strong>${fmt(o.protein, 1)} g/day</strong>`);
    } else {
    if (o.total === null) pend($('#eqTotal'), `${o.bee === null ? 'BEE' : fmt(o.bee, 1)} × ${o.af === null ? 'AF' : ff(o.af)} × ${o.inj === null ? 'IF' : ff(o.inj)} = —`);
    else eq($('#eqTotal'), `${fmt(o.bee, 1)} × ${ff(o.af)} × ${ff(o.inj)} = <strong>${fmt(o.total)} kcal/day</strong>`);
    // Protein
    if (o.protein === null) pend($('#eqProt'), `${o.pf ?? '—'} g/kg × ${a.weight ? fmt(Calc.num(a.weight), 2) : '—'} kg = —`);
    else eq($('#eqProt'), `${o.pf.toFixed(1)} g/kg × ${fmt(Calc.num(a.weight), 2)} kg = <strong>${fmt(o.protein, 1)} g/day</strong>`);
    }
    // Balance
    const parts = [];
    if (o.oralK !== null) parts.push(`${T.oral} ${fmt(o.oralK)}`);
    if (o.enK) parts.push(`EN ${fmt(o.enK)}`);
    if (o.pnK) parts.push(`PN ${fmt(o.pnK)}`);
    const intakeLine = o.intake !== null && parts.length > 1 ? `<div dir="auto" class="eqlab">${esc(T.totalIntake)}</div>${parts.map((x) => `<bdi>${esc(x)}</bdi>`).join(' + ')} = ${fmt(o.intake)} kcal<br>` : '';
    if (o.balance === null) pend($('#eqBal'), `${T.formulaBal}: ${o.total === null ? '—' : fmt(o.total)} − ${o.intake === null ? '—' : fmt(o.intake)}`);
    else {
      const lab = o.balanceType === 'deficit' ? T.deficit : o.balanceType === 'surplus' ? T.surplus : T.met;
      let html = intakeLine + `${fmt(o.total)} − ${fmt(o.intake)} = <strong>${fmt(Math.abs(o.balance))} kcal</strong> · ${esc(lab)}`;
      if (o.proteinBalance !== null) html += `<br>${fmt(o.protein, 1)} − ${fmt(o.intakeP, 1)} g = <strong>${fmt(Math.abs(o.proteinBalance), 1)} g</strong> · ${esc(o.proteinBalance > 0 ? T.proteinGap : o.proteinBalance < 0 ? T.surplus : T.met)}`;
      eq($('#eqBal'), html);
    }
    // alerts
    const al = [];
    if (o.missing.length && hasData()) al.push(`<div class="alert">${esc(T.missing)}: ${o.missing.map((m) => esc(T.miss[m])).join(', ')}</div>`);
    o.warnings.forEach((w) => al.push(`<div class="alert">${esc(T.warn[w])}</div>`));
    $('#alerts').innerHTML = al.join('');
    // result bar
    const bal = o.balance === null ? `<b class="na">—</b>` : `<b class="${o.balanceType === 'deficit' ? 'def' : o.balanceType === 'surplus' ? 'sur' : ''}">${o.balance > 0 ? '−' : o.balance < 0 ? '+' : ''}${fmt(Math.abs(o.balance))}</b>`;
    $('#resbar').innerHTML = `<div><small>${esc(T.reqd)} · ${esc(T.kcalDay)}</small><b class="${o.total === null ? 'na' : ''}">${fmt(o.total)}</b></div>
      <div><small>${esc(T.protein)} · ${esc(T.gDay)}</small><b class="${o.protein === null ? 'na' : ''}">${fmt(o.protein, 1)}</b></div>
      <div><small>${esc(o.balanceType === 'surplus' ? T.surplus : T.deficit)} · kcal</small>${bal}</div>`;
    renderStatus();
    refreshSmart(o);
    refreshMods(o);
    if (save) scheduleSave();
  }
  function hasData() { const a = st.rec.a; return !!(a.name || a.weight || a.age || a.height); }

  function renderStatus() {
    const r = st.rec, box = $('#stChips'); if (!box) return;
    if (!r.id) { box.innerHTML = `<span class="pill blue">${esc(T.newAssessment)}</span>`; return; }
    const rb = `<button class="btn sm primary" id="rptBtn">${esc(T.report)}</button>`;
    box.innerHTML = r.permanent
      ? `<span class="pill">${esc(T.perm)}</span><button class="btn sm ghost" id="permBtn">${esc(T.unsavePerm)}</button>${rb}`
      : `<span class="pill warn">${esc(T.temp)} · ${esc(T.deletesIn)} ${esc(timeLeft(r))}</span><button class="btn sm sage" id="permBtn">${esc(T.savePerm)}</button>${rb}`;
    $('#permBtn').onclick = togglePerm;
    $('#rptBtn').onclick = async () => { await doSave(); go('report'); };
  }
  async function togglePerm() {
    const r = st.rec;
    if (r.permanent && Date.now() > r.createdAt + Store.TTL && !(await ask(T.unsaveWarn, T.confirm))) return;
    r.permanent = !r.permanent;
    await doSave();
    if (!r.permanent && r.expiresAt <= Date.now()) { await Store.remove(r.id); newAssessment(); renderAssess(); toast(T.purged); return; }
    renderStatus(); toast(T.saved);
  }

  function scheduleSave() {
    if (!hasData()) return;
    $('#saveSt').textContent = T.saving;
    clearTimeout(saveTimer); saveTimer = setTimeout(doSave, 500);
  }
  function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (st.rec && hasData()) doSave(); } }
  async function doSave() {
    saveTimer = null;
    const r = st.rec; if (!r || !Store.unlocked) return;
    if (!r.id) { r.id = uid(); r.createdAt = Date.now(); }
    if (r.a.hospital) pref.set('hospital', r.a.hospital);
    await Store.save(r);
    const s = $('#saveSt'); if (s && st.rec === r) s.textContent = T.saved;
    if (st.rec === r) renderStatus();
  }

  // delegated input handling
  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.k; if (!k || !st.rec) return;
    st.rec.a[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k === 'npo') { renderOral(); if ($('#modsWrap')) renderMods(); }
    update();
  });
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-ck]'); if (!c || !st.rec) return;
    const k = c.dataset.ck; let v = c.dataset.cv;
    if (k === 'proteinFactor') v = Number(v);
    st.rec.a[k] = v;
    $$(`[data-ck="${k}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cv) === String(v)));
    if (k === 'gender' && $('#modsWrap')) renderMods();
    if (k === 'proteinLevel') {
      const steps = Calc.proteinSteps(v);
      st.rec.a.proteinFactor = steps.length === 1 ? steps[0] : (steps.includes(Number(st.rec.a.proteinFactor)) ? Number(st.rec.a.proteinFactor) : '');
      renderPf();
    }
    update();
  });

  /* ---------- records ---------- */
  function filtered() {
    const q = st.q.trim().toLowerCase(), now = Date.now(), today = localDate();
    return Store.list().filter((r) => {
      if (q && ![r.a.name, r.a.hospital, r.a.doctor].some((v) => (v || '').toLowerCase().includes(q))) return false;
      if (st.filter === 'today') return localDate(r.createdAt) === today || r.a.date === today;
      if (st.filter === 'temp') return !r.permanent;
      if (st.filter === 'perm') return r.permanent;
      if (st.filter === 'soon') return !r.permanent && r.expiresAt - now < 12 * 3600000;
      return true;
    });
  }
  function renderRecords() {
    const fl = ['all', 'today', 'temp', 'perm', 'soon'], lab = { all: T.fAll, today: T.fToday, temp: T.fTemp, perm: T.fPerm, soon: T.fSoon };
    $('#view').innerHTML = `
      <div class="card"><div class="inp"><input id="q" type="search" placeholder="${esc(T.search)}" value="${esc(st.q)}" aria-label="${esc(T.search)}"></div>
      <div class="seg" style="margin-top:10px">${fl.map((f) => `<button class="chip" data-f="${f}" aria-pressed="${st.filter === f}">${esc(lab[f])}</button>`).join('')}</div></div>
      <div class="list" id="list"></div>`;
    $('#q').oninput = (e) => { st.q = e.target.value; renderList(); };
    $$('[data-f]').forEach((b) => (b.onclick = () => { st.filter = b.dataset.f; $$('[data-f]').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderList(); }));
    renderList();
  }
  function renderList() {
    const all = Store.list(), rows = filtered(), el = $('#list');
    if (!all.length) { el.innerHTML = `<p class="empty">${esc(T.noRecords)}</p>`; return; }
    if (!rows.length) { el.innerHTML = `<p class="empty">${esc(T.noMatch)}</p>`; return; }
    el.innerHTML = rows.map((r) => {
      const a = r.a, x = r.r || {};
      const g = a.gender === 'm' ? T.male : a.gender === 'f' ? T.female : '';
      return `<article class="rec">
        <div class="t"><b>${esc(a.name || T.unnamed)}</b>${r.permanent ? `<span class="pill">${esc(T.perm)}</span>` : `<span class="pill warn">${esc(timeLeft(r))}</span>`}</div>
        <div class="meta">${esc([a.age ? a.age + ' ' + T.years : '', g, a.hospital, a.date].filter(Boolean).join(' · '))}</div>
        <div class="nums">${x.total == null ? `<span class="pill warn">${esc(T.incomplete)}</span>` : `${fmt(x.total)} ${esc(T.kcalDay)} · ${fmt(x.protein, 1)} ${esc(T.gDay)}${a.intakeEstimated ? ` · ${esc(T.estimated)}` : ''}${x.balance != null ? ` · ${esc(x.balance > 0 ? T.deficit : x.balance < 0 ? T.surplus : T.met)} ${fmt(Math.abs(x.balance))} kcal` : ''}`}${a.reviewed ? ` · ✓` : ''}</div>
        <div class="row end"><button class="btn sm ghost" data-del="${esc(r.id)}">${esc(T.del)}</button><button class="btn sm primary" data-open="${esc(r.id)}">${esc(T.open)}</button></div>
      </article>`;
    }).join('');
    $$('[data-open]', el).forEach((b) => (b.onclick = () => { flushSave(); st.rec = JSON.parse(JSON.stringify(Store.get(b.dataset.open))); go('assess'); }));
    $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
      if (!(await ask(T.delConfirm, T.del))) return;
      await Store.remove(b.dataset.del);
      if (st.rec && st.rec.id === b.dataset.del) st.rec = blankRec();
      renderList();
    }));
  }

  /* ---------- files: PDF / Excel ---------- */
  const loadScript = (src) => new Promise((res, rej) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return res();
    const el = document.createElement('script'); el.src = src; el.dataset.src = src; el.onload = res; el.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(el);
  });
  async function saveFile(name, blob) {
    try {
      const dl = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename: name, data: blob }); toast(T.savedFile); return true; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      toast(T.savedFile); return true;
    } catch (e) { toast(e && e.code === 'declined' ? T.declined : T.notAvail); return false; }
  }
  const safeName = (s) => String(s || 'patient').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'patient';
  async function exportPdf(rec) {
    toast(T.preparing);
    await loadScript('vendor/html2canvas-pro.min.js'); await loadScript('vendor/jspdf.umd.min.js');
    const h2c = window.html2canvas.default || window.html2canvas;
    const host = document.createElement('div'); host.className = 'offscreen';
    host.innerHTML = `<style>${Report.CSS}</style>` + Report.html(rec, T, st.lang);
    document.body.appendChild(host);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const canvas = await h2c(host.querySelector('.rpt'), { scale: 2, backgroundColor: '#ffffff' });
      const pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
      const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      const pxPerPt = canvas.width / pw, pageH = Math.floor(ph * pxPerPt);
      // cut pages on a blank pixel row so text lines are never split
      const ctx = canvas.getContext('2d');
      const blankRow = (yy) => { const d = ctx.getImageData(0, yy, canvas.width, 1).data; for (let k = 0; k < d.length; k += 16) if (d[k] < 245 || d[k + 1] < 245 || d[k + 2] < 245) return false; return true; };
      for (let y = 0, i = 0; y < canvas.height; i++) {
        let h = Math.min(pageH, canvas.height - y);
        if (y + h < canvas.height) { for (let k = 0; k < 400; k += 2) if (blankRow(y + h - k)) { h -= k; break; } }
        const c = document.createElement('canvas'); c.width = canvas.width; c.height = h;
        c.getContext('2d').drawImage(canvas, 0, y, c.width, c.height, 0, 0, c.width, c.height);
        if (i) pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, c.height / pxPerPt);
        y += h;
      }
      return await saveFile(`${safeName(rec.a.name)} ${rec.a.date || localDate()}.pdf`, pdf.output('blob'));
    } finally { host.remove(); }
  }
  async function xlsxBlob(sheets) {
    await loadScript('vendor/xlsx.mini.min.js');
    const wb = XLSX.utils.book_new();
    for (const [name, aoa, rtl] of sheets) { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map((_, i) => ({ wch: i === 0 ? 30 : 18 })); XLSX.utils.book_append_sheet(wb, ws, name); if (rtl) { wb.Workbook = wb.Workbook || { Views: [{}] }; wb.Workbook.Views = [{ RTL: true }]; } }
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function exportXlsx(rec) {
    const blob = await xlsxBlob([['Assessment', Report.rows(rec, T), st.lang === 'ar'], ['Foods', Report.foodRows(rec, T, st.lang), st.lang === 'ar']]);
    return saveFile(`${safeName(rec.a.name)} ${rec.a.date || localDate()}.xlsx`, blob);
  }

  /* ---------- report view ---------- */
  function renderReport() {
    const rec = st.rec; if (!rec || !rec.id) { go('assess'); return; }
    $('#view').innerHTML = `<div class="row between" style="margin-bottom:12px"><button class="btn sm ghost" id="rBack">← ${esc(T.back)}</button>
      <div class="row"><button class="btn sm primary" id="rPdf">${esc(T.exportPdf)}</button><button class="btn sm sage" id="rXls">${esc(T.exportXlsx)}</button></div></div>
      <style>${Report.CSS}</style><div class="rptwrap">${Report.html(rec, T, st.lang)}</div>`;
    $('#rBack').onclick = () => go('assess');
    $('#rPdf').onclick = () => exportPdf(rec).catch((e) => toast(e.message));
    $('#rXls').onclick = () => exportXlsx(rec).catch((e) => toast(e.message));
  }

  /* ---------- daily dashboard ---------- */
  function renderDash() {
    const day = st.dashDay || localDate();
    const recs = Store.list().filter((r) => (r.a.date || localDate(r.createdAt)) === day);
    const s = Report.stats(recs);
    const bars = (obj, lab, total) => { const tot = total || Object.values(obj).reduce((x, y) => x + y, 0) || 1; return Object.entries(obj).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="bar"><span>${esc(lab(k))}</span><span class="tr"><i style="width:${(v / tot) * 100}%"></i></span><span class="v">${v}</span></div>`).join(''); };
    const bandLab = { lt50: T.bandLt50, lt75: T.bandLt75, ge75: T.bandGe75, npo: T.bandNpo };
    const fLab = (id) => { const f = Smart.FINDINGS.find((x) => x.id === id); return f ? (st.lang === 'ar' ? f.ar : f.en) : id; };
    $('#view').innerHTML = `
      <div class="card"><div class="row between"><label class="f" style="flex:1">${esc(T.date)}<span class="inp"><input type="date" id="dDay" value="${esc(day)}"></span></label>
        <button class="btn sage" id="dXls" ${recs.length ? '' : 'disabled'} style="align-self:flex-end">${esc(T.exportDay)}</button></div></div>
      ${!recs.length ? `<p class="empty">${esc(T.noDay)}</p>` : `
      <div class="tiles">
        <div class="tile"><small>${esc(T.assessments)}</small><b>${s.n}</b></div>
        <div class="tile"><small>${esc(T.completed)}</small><b>${s.complete} <span>/ ${s.n}</span></b></div>
        <div class="tile"><small>${esc(T.reviewedN)}</small><b>${s.reviewed}</b></div>
        <div class="tile"><small>${esc(T.permanentN)}</small><b>${s.permanent}</b></div>
        <div class="tile"><small>${esc(T.avgReq)}</small><b>${fmt(s.avgReq)} <span>kcal</span></b></div>
        <div class="tile"><small>${esc(T.avgIntakePct)}</small><b>${s.avgPct === null ? '—' : s.avgPct + '%'}</b></div>
        <div class="tile"><small>${esc(T.avgDeficit)}</small><b>${fmt(s.avgDeficit)} <span>kcal</span></b></div>
      </div>
      <section class="card"><h2>${esc(T.byType)}</h2><div class="bars">${bars(Object.fromEntries(Object.entries(s.types).filter(([, v]) => v)), (k) => T[k + 'Count'], s.n)}</div></section>
      <section class="card"><h2>${esc(T.intakeBands)}</h2><div class="bars">${bars(Object.fromEntries(Object.entries(s.bands).filter(([, v]) => v)), (k) => bandLab[k])}</div></section>
      <section class="card"><h2>${esc(T.byHospital)}</h2><div class="bars">${bars(s.hospital, (k) => k)}</div></section>
      <section class="card"><h2>${esc(T.byInjury)}</h2><div class="bars">${bars(s.injury, (k) => T.grp[k])}</div></section>
      ${Object.keys(s.findings).length ? `<section class="card"><h2>${esc(T.topFindings)}</h2><div class="bars">${bars(s.findings, fLab, s.n)}</div></section>` : ''}
      <section class="card"><h2>${esc(T.dayPatients)}</h2><div class="list">${recs.map((r) => { const o = Calc.compute(r.a); return `<button class="fopt" data-dopen="${esc(r.id)}" style="width:100%"><span>${esc(r.a.name || T.unnamed)} · ${esc(r.a.hospital || '')}</span><small><bdi dir="ltr">${fmt(o.total)} kcal · ${fmt(o.protein, 1)} g${o.balance !== null ? ` · ${o.balance > 0 ? '−' : '+'}${fmt(Math.abs(o.balance))}` : ''}</bdi></small></button>`; }).join('')}</div></section>`}`;
    $('#dDay').onchange = (e) => { st.dashDay = e.target.value || localDate(); renderDash(); };
    $('#dXls').onclick = async () => { try { await saveFile(`assessments ${day}.xlsx`, await xlsxBlob([[day, Report.dayTable(recs, T), st.lang === 'ar']])); } catch (e) { toast(e.message); } };
    $$('[data-dopen]').forEach((b) => (b.onclick = () => { flushSave(); st.rec = JSON.parse(JSON.stringify(Store.get(b.dataset.dopen))); go('assess'); }));
  }

  /* ---------- product library ---------- */
  const prodSaved = () => { try { return JSON.parse(pref.get('products', '{}')) || {}; } catch (e) { return {}; } };
  const prodList = () => Products.merged(prodSaved());
  function syncProducts() { Smart.setProducts(prodList()); }
  function renderProducts() {
    const L = prodList(), nm = (p) => (st.lang === 'ar' ? p.ar : p.name);
    const mark = (p, k) => { const f = p.f[k]; if (!f) return ''; return f.src === 'label' ? '<span class="src">†</span>' : f.src === 'calc' ? '<span class="src c">‡</span>' : f.src === 'user' ? '<span class="src u">✎</span>' : ''; };
    const cell = (p, k, d = 3) => { const x = Products.val(p, k); return x === null ? '—' : `${fmt(x, d)}${mark(p, k)}`; };
    const num = Products.FIELDS.filter((f) => f.t === 'num' && !['price', 'packG', 'powder'].includes(f.k));
    const D = L.map((p) => Products.derived(p));
    const useLab = { general: T.useG, diabetes: T.useD, oncology: T.useO };
    $('#view').innerHTML = `
      <section class="card"><h2>${esc(T.compare)}</h2><p class="note">${esc(T.prodNote)}</p>
        <div class="scroll"><table class="cmp"><thead><tr><th></th>${L.map((p) => `<th>${esc(nm(p))}</th>`).join('')}</tr></thead><tbody>
          <tr><td>${esc(T.bestFor)}</td>${L.map((p) => `<td style="white-space:normal">${esc(useLab[p.use])}</td>`).join('')}</tr>
          ${num.map((f) => `<tr><td>${esc(L_(f))}</td>${L.map((p) => `<td>${cell(p, f.k)}</td>`).join('')}</tr>`).join('')}
          <tr><td>${esc(T.per100kcal)}</td>${D.map((d) => `<td>${d.proteinPer100kcal ?? '—'}</td>`).join('')}</tr>
          <tr><td>${esc(T.servPack)}</td>${D.map((d) => `<td>${d.servingsPerPack ?? '—'}</td>`).join('')}</tr>
          <tr><td>${esc(T.costServ)}</td>${D.map((d) => `<td>${d.costPerServing === null ? '—' : fmt(d.costPerServing)}</td>`).join('')}</tr>
        </tbody></table></div>
        <p class="note">${esc(T.legend)}: <span class="src">†</span> ${esc(L_(Products.SRC.label))} · <span class="src c">‡</span> ${esc(L_(Products.SRC.calc))} · <span class="src u">✎</span> ${esc(L_(Products.SRC.user))}. ${esc(st.lang === 'ar' ? 'بدون علامة' : 'No mark')} = ${esc(L_(Products.SRC.iq))}.</p>
      </section>
      ${L.map((p) => `<section class="card" id="pc-${p.id}"><div class="row between"><h2 style="margin:0">${esc(nm(p))}</h2><button class="btn sm" data-pedit="${p.id}">${esc(T.edit)}</button></div>
        <div class="pdl" style="margin-top:10px">${Products.FIELDS.map((f) => { const x = Products.val(p, f.k); return `<div><small>${esc(L_(f))}${mark(p, f.k)}</small>${x === null ? `<span class="note">${esc(T.notProvided)}</span>` : esc(f.t === 'num' ? fmt(x, 3) : x)}</div>`; }).join('')}</div></section>`).join('')}`;
    $$('[data-pedit]').forEach((b) => (b.onclick = () => editProduct(b.dataset.pedit)));
  }
  function editProduct(id) {
    const p = prodList().find((x) => x.id === id), box = $('#pc-' + id);
    box.innerHTML = `<h2>${esc(st.lang === 'ar' ? p.ar : p.name)}</h2><div class="grid">${Products.FIELDS.map((f) => { const x = Products.val(p, f.k); return f.t === 'num'
        ? `<label class="f">${esc(L_(f))}<span class="inp"><input data-pf="${f.k}" inputmode="decimal" value="${esc(x ?? '')}"></span></label>`
        : `<label class="f full">${esc(L_(f))}<span class="inp"><textarea data-pf="${f.k}" rows="2">${esc(x ?? '')}</textarea></span></label>`; }).join('')}</div>
      <div class="row end" style="margin-top:12px"><button class="btn sm ghost" id="pReset">${esc(T.resetP)}</button><button class="btn sm ghost" id="pCancel">${esc(T.cancel)}</button><button class="btn sm primary" id="pSave">${esc(T.save)}</button></div>`;
    $('#pCancel').onclick = renderProducts;
    $('#pReset').onclick = () => { const s = prodSaved(); delete s[id]; pref.set('products', JSON.stringify(s)); syncProducts(); renderProducts(); };
    $('#pSave').onclick = () => {
      const s = prodSaved(), cur = {}, def = Products.DEFAULTS.find((x) => x.id === id).f;
      $$('[data-pf]', box).forEach((el) => {
        const f = Products.FIELDS.find((x) => x.k === el.dataset.pf), raw = el.value.trim();
        const nv = raw === '' ? null : f.t === 'num' ? Calc.num(raw) : raw;
        const dv = def[f.k] ? def[f.k].v : null;
        if (String(nv ?? '') !== String(dv ?? '')) cur[f.k] = nv;
      });
      s[id] = cur; pref.set('products', JSON.stringify(s)); syncProducts(); renderProducts(); toast(T.saved);
    };
  }

  /* ---------- settings ---------- */
  function renderSettings() {
    $('#view').innerHTML = `
      <section class="card"><h2>${esc(T.language)}</h2><div class="seg">
        <button class="chip" data-lang="en" aria-pressed="${st.lang === 'en'}">English</button><button class="chip" data-lang="ar" aria-pressed="${st.lang === 'ar'}">العربية</button></div></section>
      <section class="card"><h2>${esc(T.theme)}</h2><div class="seg">
        ${['system', 'light', 'dark'].map((m) => `<button class="chip" data-theme-set="${m}" aria-pressed="${st.theme === m}">${esc(T[m])}</button>`).join('')}</div></section>
      <section class="card"><h2>${esc(T.backup)}</h2><p class="note">${esc(T.backupNote.split('.')[0])}. ${esc(T.plainBackup)}</p>
        <div class="row"><button class="btn primary" id="expBtn">${esc(T.exportB)}</button><button class="btn" id="copyBtn">${esc(T.copyB)}</button></div>
        <div class="step"><h3>${esc(T.importB)}</h3>
          <input type="file" id="impFile" accept=".json,application/json,text/plain" class="plain">
          <div class="inp" style="margin-top:8px"><textarea id="impText" rows="3" placeholder="${esc(T.pasteB)}"></textarea></div>
          <p class="err" id="impErr"></p><button class="btn" id="impBtn">${esc(T.importB)}</button></div></section>
      <section class="card"><button class="btn danger" id="wipeBtn">${esc(T.wipe)}</button></section>
      <p class="disc">${esc(T.disclaimer)}</p>`;
    $$('[data-lang]').forEach((b) => (b.onclick = () => { st.lang = b.dataset.lang; pref.set('lang', st.lang); applyLang(); renderSettings(); }));
    $$('[data-theme-set]').forEach((b) => (b.onclick = () => { st.theme = b.dataset.themeSet; pref.set('theme', st.theme); applyTheme(); renderSettings(); }));
    $('#expBtn').onclick = async () => {
      await saveFile(`nutrition-backup-${localDate()}.json`, new Blob([await Store.exportBackup()], { type: 'application/json' }));
    };
    $('#copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(await Store.exportBackup()); toast(T.copied); } catch (e) { toast(e.message); } };
    $('#impFile').onchange = async (e) => { const f = e.target.files[0]; if (f) $('#impText').value = await f.text(); };
    $('#impBtn').onclick = async () => {
      const err = $('#impErr'); err.textContent = '';
      try { const n = await Store.importBackup($('#impText').value.trim()); toast(`${T.restored} ${n}`); $('#impText').value = ''; if (st.view === 'settings') renderSettings(); }
      catch (e) { err.textContent = 'Invalid backup'; }
    };
    $('#wipeBtn').onclick = async () => { if (await ask(T.wipeConfirm, T.wipe)) { await Store.wipe(); await Store.autoOpen(); st.rec = blankRec(); go('assess'); } };
  }

  /* ---------- wiring ---------- */
  $$('#tabs button').forEach((b) => (b.onclick = () => { flushSave(); go(b.dataset.view); }));
  $('#newBtn').onclick = () => { newAssessment(); go('assess'); };
  ['pointerdown', 'keydown', 'input'].forEach((ev) => document.addEventListener(ev, bumpIdle, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); flushSave(); }
    else if (PIN_ON && Store.unlocked && hiddenAt && Date.now() - hiddenAt > IDLE_MS) lockNow();
  });
  window.addEventListener('pagehide', flushSave);
  setInterval(async () => {
    if (!Store.unlocked) return;
    const n = await Store.purgeExpired();
    if (n) {
      if (st.rec && st.rec.id && !Store.get(st.rec.id)) st.rec = blankRec();
      toast(`${n} ${T.purged}`); if (st.view !== 'settings') go(st.view);
    } else if (st.view === 'assess') renderStatus();
    else if (st.view === 'records') renderList();
  }, 60000);

  window.NA = { st, go, doSave, flushSave, exportPdf, exportXlsx }; // for automated tests
  syncProducts(); applyTheme(); applyLang();
  if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }
  Store.init().then(async () => { if (await Store.autoOpen()) startMain(); else showLock('unlock'); });
}
