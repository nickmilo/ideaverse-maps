// Display → Edit mode turns off and on in place: the map is never torn down, no frame is blank, no tucked panel slides out, and the note you're on closes and comes back
// VIEW=<data-v name or button id, such as stars, gocompass, gocockpit> picks the map; HOLO=1 starts in the Holodeck, PIN=1 pins the primary note first; any vault with more than 10 notes
module.exports = async ({ page, sleep, shot }) => {
  let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); }, V = process.env.VIEW || 'emergence';
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(() => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-editm'] = true; s['iv-recent'] = true; s['iv-recopen'] = false; s['iv-hudcol'] = true; s['iv-holo'] = false; });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3500);
  await page.evaluate(v => { const b = document.querySelector(v.startsWith('go') ? '.ivm #' + v : `.ivm [data-v="${v}"]`); if (!b) throw new Error('no button for ' + v); if (b.getAttribute('aria-pressed') !== 'true') b.click(); document.body.click(); }, V); await sleep(2500);
  const REC = '.ivm .ivm-recents:not(.ivm-lkhud)', click = s => page.evaluate(s => { const e = document.querySelector(s); if (e && !e.hidden) e.click(); }, s);
  // pick a note from Recents, then tuck every panel away
  if (await page.evaluate(REC => document.querySelector(REC)?.hidden !== false, REC)) { await click('.ivm .rectab'); await sleep(700); }
  await page.evaluate(REC => document.querySelectorAll(REC + ' .rcr')[3].click(), REC); await sleep(2500);
  await click(REC + ' .ivm-x'); await sleep(900);
  await page.evaluate(() => { const q = s => document.querySelector('.ivm ' + s), L = q('#legend'), D = q('#animdock'); if (L && !L.classList.contains('collapsed')) (L.querySelector('.lh') || L).click(); if (D && !D.hidden) D.querySelector('.acol')?.click(); }); await sleep(900);
  if (process.env.PIN) { await click('.ivm-card-left .cardpin'); await sleep(400); }
  if (process.env.HOLO) { await click('.ivm-card-left .cardholo'); await sleep(1200); }
  const state = () => page.evaluate(() => { const on = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0, L = document.querySelector('.ivm-card-left'), R = document.querySelector('.ivm-card-right'); return { view: document.querySelector('.ivm').dataset.view, left: on(L), right: on(R), title: on(L) ? L.querySelector('.cardt').textContent : '', text: on(L) ? (L.querySelector('.cm-content')?.textContent || '').length : 0, orbs: on(document.querySelector('.ivm-orbs')), holo: document.querySelector('.ivm').classList.contains('holo'), veil: on(document.querySelector('.ivm-holoveil')), tag: on(document.querySelector('#holotag')), sw: [...document.querySelectorAll('.ivm #disppop > *')].find(x => x.textContent.trim().startsWith('Edit mode')).querySelector('input').checked, saved: app.plugins.plugins['ideaverse-maps'].data.state['iv-editm'] }; });
  // flips the switch and looks at every frame for 1.6 s: is it the same map, is the canvas painted, which panels show
  const flip = () => page.evaluate(() => new Promise(res => {
    const root = document.querySelector('.ivm'), SEL = ['.ivm-recents:not(.ivm-lkhud)', '.ivm-lkhud', '#legend', '#animdock', '.ivm-ghost', '.ivm-loading'], out = { frames: 0, gone: 0, blank: 0, came: new Set() };
    const vis = () => SEL.filter(s => [...document.querySelectorAll('.ivm-host ' + s)].some(e => { if (e.hidden) return false; const r = e.getBoundingClientRect(); const o = +getComputedStyle(e).opacity; return o > .03 && r.width > 30 && r.height > 30; })), was = new Set(vis());
    const ink = () => { const cv = [...document.querySelectorAll('.ivm main canvas')].find(c => c.getBoundingClientRect().width > 300); if (!cv || !cv.width) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++; return n; };
    [...root.querySelectorAll('#disppop > *')].find(x => x.textContent.trim().startsWith('Edit mode')).querySelector('input').click();
    const t0 = performance.now(), step = () => { out.frames++; if (!root.isConnected) out.gone++; if (!ink()) out.blank++; for (const s of vis()) if (!was.has(s)) out.came.add(s); if (performance.now() - t0 < 1600) requestAnimationFrame(step); else res({ ...out, came: [...out.came] }); }; requestAnimationFrame(step); }));
  const check = (n, f) => { ok(`${n}: same map throughout`, !f.gone, `${f.gone} of ${f.frames} frames without it`); ok(`${n}: no blank frame`, !f.blank, `${f.blank} blank`); ok(`${n}: no panel slides out`, !f.came.length, f.came.join(' ')); };
  console.log('legend tucked:', await page.evaluate(() => document.querySelector('.ivm #legend').classList.contains('collapsed')));
  const a = await state(); console.log(JSON.stringify(a)); ok('starts with a note open', a.left && a.orbs && a.text > 0, a.title); if (process.env.SH) await shot(`em-${V}-1`);
  check('off', await flip()); await sleep(900); const b = await state(); console.log(JSON.stringify(b)); if (process.env.SH) await shot(`em-${V}-2`);
  ok('off: editors, orbs, and Holodeck go', !b.left && !b.right && !b.orbs && !b.holo && !b.veil && !b.tag); ok('off: switch and saved setting agree', b.sw === false && b.saved === false);
  check('on', await flip()); await sleep(1500); const c = await state(); console.log(JSON.stringify(c)); if (process.env.SH) await shot(`em-${V}-3`);
  ok('on: the same note comes back, with its text', c.left && c.title === a.title && c.text > 0 && c.orbs, `${a.title} → ${c.title}`); ok('on: Holodeck as before', c.holo === a.holo); ok('on: switch and saved setting agree', c.sw === true && c.saved === true);
  // off, pick another note, on: that note opens
  if (!process.env.PIN && !process.env.HOLO) { await flip(); await click('.ivm .rectab'); await sleep(700); const want = await page.evaluate(REC => { const r = document.querySelectorAll(REC + ' .rcr')[6], t = r.querySelector('.rcn').textContent; r.click(); return t; }, REC); await sleep(1500); const m = await state(); ok('off: a picked note opens no editor', !m.left); await click(REC + ' .ivm-x'); await sleep(500);
    await flip(); await sleep(900); const d = await state(); ok('on: the note picked meanwhile opens', d.left && want.includes(d.title), `${want} → ${d.title}`); }
  // quick flips end where the switch says
  await page.evaluate(() => { const i = [...document.querySelectorAll('.ivm #disppop > *')].find(x => x.textContent.trim().startsWith('Edit mode')).querySelector('input'); for (let k = 0; k < 5; k++) i.click(); }); await sleep(1500); const q = await state(); ok('five quick flips end off', !q.sw && !q.left && !q.orbs);
  ok('no errors', !errs.length, errs.slice(0, 3).join(' | ')); console.log(bad ? `${bad} FAILED` : 'all passed'); };
