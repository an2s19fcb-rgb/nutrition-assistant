const { chromium } = require('/opt/node-tools/node_modules/playwright');
const assert = require('assert');
const URL_ = process.argv[2], SHOTS = process.argv[3];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errs.push(m.text()));
  let n = 0; const ok = (msg) => { n++; console.log('✓', msg); };
  const saved = () => p.waitForFunction(() => document.querySelector('#saveSt').textContent === 'Saved');
  await p.goto(URL_);
  await p.waitForSelector('#main:not([hidden])'); ok('Opens straight to Basic Assessment, no PIN');
  assert.ok(await p.locator('#lock').isHidden());
  // selects
  const ages = await p.$$eval('[data-k=age] option', (o) => o.map((x) => x.value).filter(Boolean));
  assert.strictEqual(ages[0], '16'); assert.strictEqual(ages.at(-1), '90'); assert.strictEqual(ages.length, 75); ok('Age 16–90 picker');
  const hs = await p.$$eval('[data-k=height] option', (o) => o.map((x) => x.value).filter(Boolean));
  assert.deepStrictEqual([hs[0], hs[1], hs.at(-1), hs.length], ['130', '135', '210', 17]); ok('Height 130–210 step 5');
  const ws = await p.$$eval('[data-k=weight] option', (o) => o.map((x) => x.value).filter(Boolean));
  assert.deepStrictEqual([ws[0], ws[1], ws.at(-1), ws.length], ['30', '35', '200', 35]); ok('Weight 30–200 step 5');
  assert.deepStrictEqual(await p.$$eval('[data-ck=hospital]', (o) => o.map((x) => x.textContent)), ['KGH', 'AEH', 'SCC']); ok('Hospital chips KGH / AEH / SCC');
  assert.strictEqual(await p.locator('text=More details').count(), 0); assert.strictEqual(await p.locator('[data-k=email],[data-k=phone],[data-k=address]').count(), 0); ok('More details removed');
  // patient A
  await p.fill('[data-k=name]', 'Test Patient A'); await p.selectOption('[data-k=age]', '60'); await p.click('[data-ck=gender][data-cv=m]');
  await p.selectOption('[data-k=height]', '170'); await p.selectOption('[data-k=weight]', '70'); await p.click('[data-ck=hospital][data-cv=KGH]');
  await p.fill('[data-k=doctor]', 'Dr. Test One');
  await p.click('[data-ck=activity][data-cv=bed]'); await p.click('[data-ck=injury][data-cv=none]'); await p.click('[data-ck=proteinLevel][data-cv=normal]');
  assert.match(await p.textContent('#eqTotal'), /1,750 × 1.2 × 1.0 = 2,100 kcal\/day/); ok('Total 2,100 kcal');
  assert.match(await p.textContent('#alerts'), /Missing: intake/); ok('Intake missing until entered');
  // smart food intake
  await p.click('#fopen'); await p.click('[data-fadd=bread_wheat]'); await p.click('[data-fadd=egg_1]'); await p.click('[data-fadd=rice_oil]');
  assert.strictEqual(await p.getAttribute('[data-fadd=egg_1]', 'aria-pressed'), 'true'); ok('Tap selects food');
  await p.click('[data-fadd=rice_oil]'); assert.strictEqual(await p.getAttribute('[data-fadd=rice_oil]', 'aria-pressed'), 'false'); ok('Tap again removes food');
  await p.click('[data-fg=misc]'); assert.strictEqual(await p.locator('[data-fadd]').count(), 8); ok('Food group filter');
  await p.click('[data-fadd=falafel_1]'); await p.click('[data-fg=all]');
  await p.fill('#fq', 'chick'); assert.strictEqual(await p.locator('[data-fadd]').count(), 2); ok('Food search');
  await p.click('#fdone');
  // 60 y man 70 kg bedridden no injury: factor = 1*1*1*0.85*1 = 0.85 → bread 85→75 g, egg 1.7→2, falafel 0.85→1
  const est = await p.evaluate(() => NA.st.rec.a.foods.map((x) => [x.id, x.q, !!x.manual]));
  assert.deepStrictEqual(est, [['bread_wheat', 75, false], ['egg_1', 2, false], ['falafel_1', 1, false]]); ok('Quantities estimated from patient data: 75 g bread, 2 eggs, 1 falafel');
  assert.match(await p.textContent('#foodRes'), /Estimated intake/); assert.match(await p.textContent('#foodRes'), /580 kcal · 30.6 g/); ok('Estimated intake 580 kcal / 30.6 g shown directly');
  assert.match(await p.textContent('#eqBal'), /2,100 − 580 = 1,520 kcal · Deficit/); ok('Deficit from estimate');
  assert.strictEqual((await p.textContent('#alerts')).trim(), ''); ok('No missing inputs');
  // patient changes update estimate
  await p.click('[data-ck=injury][data-cv=inf_severe]');
  const est2 = await p.evaluate(() => NA.st.rec.a.foods.map((x) => x.q)); assert.deepStrictEqual(est2, [50, 1, 0.5]); ok('Severe infection lowers estimate (50 g, 1 egg, ½ sandwich)');
  await p.click('[data-ck=injury][data-cv=none]');
  // manual override
  await p.click('#adjBox summary'); await p.selectOption('[data-fq="1"]', '3');
  assert.deepStrictEqual(await p.evaluate(() => NA.st.rec.a.foods[1]), { id: 'egg_1', q: 3, manual: true }); ok('Manual override kept');
  await p.click('[data-ck=activity][data-cv=out]');
  assert.strictEqual(await p.evaluate(() => NA.st.rec.a.foods[1].q), 3); assert.strictEqual(await p.evaluate(() => NA.st.rec.a.foods[0].q), 100); ok('Override survives patient changes; others re-estimate');
  await p.click('[data-frs="1"]'); assert.strictEqual(await p.evaluate(() => NA.st.rec.a.foods[1].q), 2); ok('Use estimate restores auto');
  await p.click('[data-ck=activity][data-cv=bed]');
  await saved(); ok('Autosaved');
  await p.screenshot({ path: SHOTS + '/05-food.png', fullPage: true });
  await p.click('#foodSel [data-frm="2"]'); assert.match(await p.textContent('#foodRes'), /335 kcal/); ok('Remove food updates totals');
  // smart notes
  await p.waitForSelector('#smF');
  const sugg = await p.$$eval('#smF .sugg', (b) => b.map((x) => x.dataset.sf)); assert.deepStrictEqual(sugg.sort(), ['low_protein', 'poor_intake', 'supplement']); ok('Findings suggested from patient data');
  await p.click('[data-sf=poor_intake]'); await p.click('[data-sf=low_protein]');
  let note = await p.inputValue('#smText');
  assert.match(note, /Findings: Poor oral intake; Inadequate protein intake/); assert.match(note, /Daily plan \(Ensure Complete\):\n08:00  Small meal\n11:00  Ensure Complete/); ok('Smart note: one daily plan with supplement between meals');
  assert.match(note, /Add protein: |Gap /); assert.match(note, /Avoid: skipping meals/); assert.ok(note.split('\n').length < 20); ok('Short: plan, protein, tips and avoid in one part');
  await p.click('[data-sp=prosure]'); note = await p.inputValue('#smText'); assert.match(note, /Daily plan \(ProSure\)/); ok('Change the supplement product');
  await p.click('[data-sp=auto]');
  await p.click('[data-ck=injury][data-cv=inf_moderate]'); note = await p.inputValue('#smText'); assert.match(note, /Target 3,150 kcal/); assert.ok(await p.locator('#smF .sugg[data-sf=increased_req]').count() === 1); ok('Suggestions follow patient changes');
  await p.click('[data-ck=injury][data-cv=none]');
  await p.fill('#smText', 'Edited note text'); await p.click('[data-ck=activity][data-cv=out]'); assert.strictEqual(await p.inputValue('#smText'), 'Edited note text'); ok('Manual edits kept');
  await p.click('#smRegen'); assert.match(await p.inputValue('#smText'), /Smart note/); ok('Regenerate');
  await p.click('[data-ck=activity][data-cv=bed]');
  await saved();
  // optional modules
  await p.click('[data-modon=diabetes]'); await p.waitForSelector('#mod-diabetes');
  assert.deepStrictEqual(await p.$$eval('#mod-diabetes .f', (x) => x.length), 6); ok('Diabetes: type, diagnosed, treatment, last glucose, HbA1c, routine');
  let dr = await p.textContent('#modres-diabetes'); assert.match(dr, /—/); ok('Diabetes: all fields optional');
  await p.click('[data-mk="diabetes.type"][data-mv=t2]'); await p.fill('[data-mk="diabetes.hba1c"]', '9.5'); await p.fill('[data-mk="diabetes.glucose"]', '220');
  await p.click('[data-mk="diabetes.diet"][data-mv=skips]');
  dr = await p.textContent('#modres-diabetes');
  assert.match(dr, /HbA1c 9.5% is very high/); assert.match(dr, /above the usual hospital target range of 140–180/); assert.match(dr, /Skips meals/); ok('Diabetes module: HbA1c, glucose and routine alerts');
  note = await p.inputValue('#smText'); assert.match(note, /Daily plan \(Glucerna\)/); assert.match(note, /½ plate vegetables/); assert.match(note, /sugar, sweets, juice/); ok('Smart note switches to diabetes plan (Glucerna, plate, no sugar)');
  await p.click('[data-modon=oncology]'); await p.waitForSelector('#mod-oncology');
  assert.deepStrictEqual(await p.$$eval('#mod-oncology .f', (x) => x.length) >= 4, true);
  await p.click('[data-mk="oncology.site"][data-mv=colorectal]'); await p.click('[data-mk="oncology.treat"][data-mv=chemo]'); await p.click('[data-mk="oncology.impact"][data-mv=nausea]');
  assert.match(await p.textContent('#eqTotal'), /2,100.*25 kcal × 70 kg = 1,750 kcal\/day/); assert.match(await p.textContent('#eqProt'), /1.5 g\/kg × 70 kg = 105 g\/day/); ok('Oncology: ESPEN 25 kcal/kg (bedridden) and 1.5 g/kg (affects eating) replace the sheet');
  assert.match(await p.textContent('#resbar'), /1,750/); const or_ = await p.textContent('#modres-oncology'); assert.match(or_, /sheet result 2100 kcal/); assert.match(or_, /bedridden/); ok('Oncology: explains what changed and why');
  await p.selectOption('[data-mk="oncology.kcalkg"]', '30'); assert.match(await p.textContent('#eqTotal'), /30 kcal × 70 kg = 2,100/); await p.selectOption('[data-mk="oncology.kcalkg"]', ''); ok('Oncology: clinician can adjust kcal/kg');
  note = await p.inputValue('#smText'); assert.match(note, /Daily plan \(ProSure\)/); assert.match(note, /ESPEN oncology/); assert.match(note, /cold or room-temperature/); assert.match(note, /raw or undercooked/); ok('Smart note switches to oncology plan (ProSure, ESPEN, symptoms, chemo food safety)');
  await p.screenshot({ path: SHOTS + '/08-onc.png', fullPage: true });
  await p.click('[data-modon=oncology]'); assert.match(await p.textContent('#eqTotal'), /1,750 × 1.2 × 1.0 = 2,100 kcal\/day/); ok('Oncology off: sheet result back');
  await p.click('[data-modon=weight]'); await p.waitForSelector('#mod-weight');
  assert.match(await p.textContent('#mod-weight'), /Current weight\s*70 kg\s*BMI 24.2/); ok('Weight: current weight and BMI taken automatically');
  for (const k of ['reason', 'chronic', 'drugs']) assert.strictEqual(await p.locator(`[data-mk="weight.${k}"]`).count(), 1);
  assert.strictEqual(await p.locator('[data-mk="weight.trend"]').count(), 2); assert.strictEqual(await p.locator('[data-mk="weight.life"]').count(), 4); assert.strictEqual(await p.locator('[data-mk="weight.app"]').count(), 4); ok('Weight: reason, history, lifestyle, appetite, diseases, medications');
  assert.strictEqual(await p.getAttribute('[data-mk="weight.goal"][data-mv=maintain]', 'data-why'), 'data'); ok('Plan suggested from BMI (maintain)');
  await p.click('[data-mk="weight.goal"][data-mv=loss]'); await p.click('[data-mk="weight.life"][data-mv=sed]');
  let wr = await p.textContent('#modres-weight');
  assert.match(wr, /Weight loss is not proposed/); assert.ok(!/Target daily energy/.test(wr)); ok('Weight loss blocked (poor intake, intake < 50%)');
  assert.strictEqual(await p.locator('[data-mk="weight.override"]').count(), 1); ok('Clinician override offered');
  await p.click('[data-mk="weight.goal"][data-mv=gain]'); await p.click('[data-mk="weight.trend"][data-mv=down]'); await p.click('[data-mk="weight.app"][data-mv=low]');
  await p.fill('[data-mk="weight.reason"]', 'after surgery'); await p.fill('[data-mk="weight.chronic"]', 'hypertension');
  wr = await p.textContent('#modres-weight');
  assert.match(wr, /1,467.5 × 1.2 = 1,761 kcal/); assert.match(wr, /\+500 kcal/); assert.match(wr, /2,261 kcal · 105 g/); assert.match(wr, /Proposed/); ok('Gain: Mifflin 1,467.5 × 1.2 (inactive) + 500 = 2,261 kcal, protein 1.5 × 70 = 105 g');
  const pt = await p.textContent('#wmPlan');
  assert.strictEqual(await p.locator('#wmPlan tbody tr').count(), 7); assert.match(pt, /Glucerna/); assert.match(pt, /Breakfast/); assert.ok(!/Olives/.test(pt)); ok('Weekly 7-day table; diabetes -> Glucerna; hypertension -> no olives');
  note = await p.inputValue('#smText');
  assert.match(note, /Weight management: Weight gain · BMI 24.2 · 70 kg/); assert.match(note, /Reason: after surgery/); assert.match(note, /Day 1 of the weekly plan/); assert.match(note, /08:00  Breakfast replacement: Glucerna 1 serving = 5 scoops \+ 200 ml water/); assert.match(note, /17:00  Snack replacement: Glucerna/); ok("Smart note follows the weight plan; Glucerna by Abbott BMI plan (BMI 24.2: replace breakfast + snack), 5 scoops + 200 ml");
  await p.click('[data-wprod=ensure]'); note = await p.inputValue('#smText'); assert.match(note, /Ensure Complete 1 serving = 6 scoops \+ 195 ml water \(230 kcal, 8.6 g\)/); ok('Supplement switch: Ensure with scoops and water');
  await p.check('[data-mk="weight.approved"]'); assert.match(await p.textContent('#modres-weight'), /Approved/); ok('Clinician approval');
  await p.click('#mod-weight details:last-of-type summary');
  await p.fill('#wlDate', '2026-12-01'); await p.fill('#wlW', '68'); await p.click('#wlAdd');
  await p.fill('#wlDate', '2026-12-10'); await p.fill('#wlW', '70'); await p.click('#wlAdd');
  await p.waitForSelector('#wlSvg polyline'); const lb = await p.textContent('#wlBox');
  assert.match(lb, /\+2 kg/); ok('Weight tracker: 2 entries, +2 kg, trend chart');
  await p.click('[data-mk="weight.life"][data-mv=mod]');
  assert.match(await p.textContent('#modres-weight'), /Proposed/); assert.strictEqual(await p.isChecked('[data-mk="weight.approved"]'), false); ok('Changing targets after approval makes them Proposed again');
  await saved();
  await p.screenshot({ path: SHOTS + '/09-mods.png', fullPage: true });
  // NPO + EN
  await p.check('[data-k=npo]'); assert.strictEqual(await p.locator('#fopen').count(), 0); ok('NPO hides oral food');
  await p.click('[data-ck=npoRoute][data-cv=ng]'); note = await p.inputValue('#smText'); assert.match(note, /NPO · fluids by N.G tube/); assert.match(note, /by N.G tube/); assert.match(await p.textContent('#wmPlan'), /NPO/); ok('NPO + N.G tube: fluid plan in smart note, weekly meals paused');
  await p.click('[data-ck=npoRoute][data-cv=oral]'); assert.match(await p.inputValue('#smText'), /soup/); ok('NPO oral fluids: meals become soups');
  await p.screenshot({ path: SHOTS + '/10-npo.png', fullPage: true });
  await p.click('text=Enteral / parenteral nutrition'); await p.fill('[data-k=enKcal]', '1000'); await p.fill('[data-k=enProtein]', '40');
  assert.match(await p.textContent('#eqBal'), /Oral 0 \+ EN 1,000 = 1,000 kcal/); assert.match(await p.textContent('#eqBal'), /2,100 − 1,000 = 1,100 kcal/); ok('NPO + enteral 1,000 kcal recorded separately');
  await p.uncheck('[data-k=npo]'); assert.match(await p.textContent('#foodRes'), /335 kcal/); ok('Foods kept after NPO unchecked');
  await saved();
  // patient B: doctor suggestion
  await p.click('#newBtn');
  assert.strictEqual(await p.locator('[data-doc]').count(), 1); await p.click('[data-doc="Dr. Test One"]');
  assert.strictEqual(await p.inputValue('[data-k=doctor]'), 'Dr. Test One'); ok('Previous doctor suggested and filled with one tap');
  assert.strictEqual(await p.getAttribute('[data-ck=hospital][data-cv=KGH]', 'aria-pressed'), 'true'); ok('Hospital remembered');
  await p.fill('[data-k=name]', 'Test Patient B'); await p.selectOption('[data-k=weight]', '85');
  await p.click('[data-ck=activity][data-cv=out]'); await p.click('[data-ck=injury][data-cv=tr_head]');
  assert.match(await p.textContent('#eqTotal'), /2,125 × 1.3 × 1.6 = 4,420/); ok('85 kg out of bed head injury = 4,420');
  await p.fill('[data-k=intakeKcal]', '1500'); assert.match(await p.textContent('#eqBal'), /4,420 − 1,500 = 2,920/); ok('Manual intake still possible');
  await saved();
  // learning: make 3 similar notes then check suggestions on a 4th
  for (let i = 0; i < 3; i++) {
    await p.click('#newBtn'); await p.fill('[data-k=name]', 'Learn ' + i); await p.selectOption('[data-k=age]', '50'); await p.click('[data-ck=gender][data-cv=m]');
    await p.selectOption('[data-k=weight]', '80'); await p.click('[data-ck=activity][data-cv=out]'); await p.click('[data-ck=injury][data-cv=su_minor]');
    await p.click('[data-ck=proteinLevel][data-cv=normal]'); await p.fill('[data-k=intakeKcal]', '2500'); await p.fill('[data-k=intakeProtein]', '70');
    await p.click('[data-sf=weight_loss]');
    await saved();
  }
  await p.click('#newBtn'); await p.fill('[data-k=name]', 'Learn 4'); await p.selectOption('[data-k=age]', '55'); await p.click('[data-ck=gender][data-cv=m]');
  await p.selectOption('[data-k=weight]', '75'); await p.click('[data-ck=activity][data-cv=out]'); await p.click('[data-ck=injury][data-cv=su_major]');
  await p.click('[data-ck=proteinLevel][data-cv=normal]'); await p.fill('[data-k=intakeKcal]', '2300'); await p.fill('[data-k=intakeProtein]', '65');
  assert.strictEqual(await p.getAttribute('[data-sf=weight_loss]', 'data-why'), 'history'); ok('Learned: finding suggested from 3 similar previous patients');
  await p.screenshot({ path: SHOTS + '/07-smart.png', fullPage: true });
  await saved();
  await p.evaluate(async () => { for (const r of Store.list()) if (/^Learn/.test(r.a.name)) await Store.remove(r.id); });
  // records
  await p.click('#tabs [data-view=records]'); assert.strictEqual(await p.locator('.rec').count(), 2);
  await p.fill('#q', 'test one'); assert.strictEqual(await p.locator('.rec').count(), 2); ok('Search by doctor');
  await p.fill('#q', ''); await p.click('[data-open]:right-of(:text("Test Patient A"))').catch(() => {});
  await p.click('#tabs [data-view=records]'); await p.fill('#q', 'patient a'); await p.click('[data-open]');
  assert.match(await p.textContent('#foodRes'), /335 kcal/); assert.strictEqual(await p.inputValue('[data-k=weight]'), '70'); ok('Reopened record keeps foods, EN and picks');
  // permanent + expiry
  await p.click('#permBtn'); await p.waitForFunction(() => /Saved permanently/.test(document.querySelector('#stChips').textContent));
  const purged = await p.evaluate(async () => { const r = Store.list().find((x) => x.a.name === 'Test Patient B'); r.createdAt -= 73 * 3600e3; await Store.save(r); return Store.purgeExpired(); });
  assert.strictEqual(purged, 1); ok('72h deletion still works; permanent kept');
  // report + exports
  await p.click('#tabs [data-view=assess]');
  await p.click('#rptBtn'); await p.waitForSelector('.rpt');
  const rt = await p.textContent('.rpt');
  assert.match(rt, /Nutrition Assessment Report/); assert.match(rt, /2,100 kcal\/day/); assert.match(rt, /Test Patient A/); assert.match(rt, /Smart note/); assert.match(rt, /Diabetes assessment/); assert.match(rt, /Weight management/); ok('Report shows patient, calculations, intake, smart note and modules');
  const [dl1] = await Promise.all([p.waitForEvent('download'), p.click('#rPdf')]);
  const pdfPath = SHOTS + '/report.pdf'; await dl1.saveAs(pdfPath);
  const pdf = require('fs').readFileSync(pdfPath); assert.strictEqual(pdf.slice(0, 4).toString(), '%PDF'); assert.ok(pdf.length > 20000); ok(`PDF exported (${Math.round(pdf.length / 1024)} KB): ${dl1.suggestedFilename()}`);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#rXls')]);
  const xPath = SHOTS + '/report.xlsx'; await dl2.saveAs(xPath);
  const XLSX = require('/tmp/vend/node_modules/xlsx'); const wb = XLSX.readFile(xPath);
  const rowsA = XLSX.utils.sheet_to_json(wb.Sheets.Assessment, { header: 1 });
  const get = (k) => (rowsA.find((r) => r[0] === k) || [])[1];
  assert.strictEqual(get('Total caloric requirement (kcal/day)'), 2100); assert.strictEqual(get('Patient name'), 'Test Patient A'); assert.strictEqual(get('Weight (kg)'), 70);
  assert.ok(XLSX.utils.sheet_to_json(wb.Sheets.Foods, { header: 1 }).length >= 3); ok('Excel exported with assessment + foods sheets, values correct');
  await p.click('#rBack');
  // dashboard
  await p.click('#tabs [data-view=dash]'); await p.waitForSelector('.tiles');
  const tiles = await p.$$eval('.tile b', (b) => b.map((x) => x.textContent.trim()));
  assert.strictEqual(tiles[0], '1'); ok('Dashboard counts today’s assessments');
  assert.match(await p.textContent('#view'), /KGH/); assert.match(await p.textContent('#view'), /Diabetes/); assert.match(await p.textContent('#view'), /Below 50%|50–75%|75% or more/); ok('Dashboard breakdowns');
  await p.screenshot({ path: SHOTS + '/08-dash.png', fullPage: true });
  const [dl3] = await Promise.all([p.waitForEvent('download'), p.click('#dXls')]);
  await dl3.saveAs(SHOTS + '/day.xlsx'); const day = XLSX.utils.sheet_to_json(XLSX.readFile(SHOTS + '/day.xlsx').Sheets[XLSX.readFile(SHOTS + '/day.xlsx').SheetNames[0]], { header: 1 });
  assert.strictEqual(day.length, 2); assert.strictEqual(day[1][1], 'Test Patient A'); ok('Day export: one row per patient');
  // persistence across reload without PIN
  await p.reload(); await p.waitForSelector('#main:not([hidden])');
  assert.strictEqual(await p.evaluate(() => Store.list().length), 1); ok('Data persists across reload without PIN');
  const raw = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('nutrition-assistant'); r.onsuccess = () => { const q = r.result.transaction('rec').objectStore('rec').getAll(); q.onsuccess = () => res(JSON.stringify(q.result)); }; }));
  assert.ok(!raw.includes('Test Patient')); ok('Records still encrypted at rest (device key)');
  // product library
  await p.click('#tabs [data-view=products]'); await p.waitForSelector('.cmp');
  const cmp = await p.textContent('.cmp');
  assert.match(cmp, /Ensure Complete/); assert.match(cmp, /230/); assert.match(cmp, /8\.6/); assert.match(cmp, /10\.16/); assert.match(cmp, /302/); assert.match(cmp, /15\.97/); assert.match(cmp, /1\.06/); assert.match(cmp, /228/); assert.match(cmp, /800\.3/); ok('Comparison table: Ensure 230/8.6, Glucerna 228 kcal/10.16 g/myo-inositol 800.3 mg, ProSure 302/15.97/EPA 1.06');
  assert.ok(!/†/.test(cmp)); assert.match(await p.textContent('#pc-prosure'), /†/); ok('Numbers all from Abbott files; remaining label values (ProSure storage) still marked †');
  assert.match(await p.textContent('#pc-glucerna'), /Not provided/); ok('Missing values shown as Not provided, not invented');
  await p.click('[data-pedit=ensure]'); await p.fill('[data-pf=price]', '25000'); await p.click('#pSave');
  const costRow = await p.$$eval('.cmp tr', (rs) => rs.map((r) => r.textContent).find((t) => /Cost per serving/.test(t)));
  assert.match(costRow, /3,378/); ok('Price entered → cost per serving 25,000 ÷ 7.4 = 3,378 IQD');
  await p.screenshot({ path: SHOTS + '/10-products.png', fullPage: true });
  // supplement servings in smart notes
  await p.click('#tabs [data-view=records]'); await p.fill('#q', 'patient a'); await p.click('[data-open]');
  await p.click('[data-sf=supplement]');
  const sn = await p.inputValue('#smText'); assert.match(sn, /Supplement: Ensure Complete 3 servings\/day/); assert.match(sn, /Ensure Complete 1 serving = 6 scoops \+ 195 ml water/); ok('Smart note (weight plan): supplement servings and preparation from the product library');
  await p.click('[data-sf=supplement]');
  // Arabic
  await p.click('#tabs [data-view=settings]'); await p.click('[data-lang=ar]');
  await p.click('#tabs [data-view=records]'); await p.click('[data-open]');
  assert.match(await p.textContent('#foodSel'), /خبز حنطة/); ok('Arabic food names');
  await p.click('#fopen');
  await p.screenshot({ path: SHOTS + '/06-ar-food.png', fullPage: true });
  await p.click('#fdone');
  await p.click('#tabs [data-view=settings]'); await p.click('[data-lang=en]');
  // backup / wipe / restore
  const backup = await p.evaluate(() => Store.exportBackup());
  await p.click('#wipeBtn'); await p.click('#dlgYes'); await p.waitForFunction(() => Store.list().length === 0); ok('Erase all');
  await p.click('#tabs [data-view=settings]'); await p.fill('#impText', backup); await p.click('#impBtn');
  await p.waitForFunction(() => Store.list().length === 1); ok('Backup restored');
  assert.deepStrictEqual(errs, []); ok('No console errors');
  console.log(`e2e passed: ${n}`);
  await b.close();
})().catch((e) => { console.error('FAIL', e.message.slice(0, 600)); process.exit(1); });
