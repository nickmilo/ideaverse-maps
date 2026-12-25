// Display → Recents HUD works on every map, with Edit mode on or off (EDITM=0): the tab shows, opens the list, a row picks its note, and the switch takes it all away
// VIEWS=<comma list of data-v names or button ids, such as emergence,gotreemap> picks the maps; NARROW=1 checks a 700px pane too, SYNC=1 that with Sync on a row opens its note in an Obsidian tab; any vault with more than 10 notes
module.exports = async ({ page, sleep, shot }) => {
  const EM = process.env.EDITM !== '0'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(EM => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-editm'] = EM; s['iv-recent'] = true; s['iv-recopen'] = false; }, EM);
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3500);
  const REC = '.ivm-recents:not(.ivm-lkhud)', M = () => page.evaluate(REC => { const q = s => document.querySelector('.ivm ' + s), on = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0, P = q(REC), c = q('main').getBoundingClientRect(), t = q('.rectab'), b = (on(P) ? P : t).getBoundingClientRect();
    return { view: document.querySelector('.ivm').dataset.view, tab: on(t), list: on(P), rows: on(P) ? P.querySelectorAll('.rcr').length : 0, inside: b.left >= c.left && b.right <= c.right + 1 && b.top >= c.top && b.bottom <= c.bottom + 1 }; }, REC);
  const click = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (e && !e.hidden) e.click(); }, s);
  const flip = () => page.evaluate(() => [...document.querySelectorAll('.ivm #disppop > *')].find(x => x.textContent.trim().startsWith('Recents HUD')).querySelector('input').click());
  const VIEWS = (process.env.VIEWS || 'emergence,stars,gocompass').split(','); console.log('Edit mode', EM ? 'on' : 'off');
  for (const [k, v] of VIEWS.entries()) {
    await page.evaluate(v => { const b = document.querySelector(v.startsWith('go') ? '.ivm #' + v : `.ivm [data-v="${v}"]`); if (!b) throw new Error('no button for ' + v); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); document.body.click(); }, v); await sleep(1500);
    await click(REC + ' .ivm-x'); await sleep(400);   // the Starship opens it by itself
    const a = await M(); await click('.rectab'); await sleep(700); const b = await M(), want = await page.evaluate(([REC, k]) => { const r = document.querySelectorAll('.ivm ' + REC + ' .rcr')[2 + k]; if (!r || r.classList.contains('on')) return null; const t = r.querySelector('.rcn').textContent; r.click(); return t; }, [REC, k]);   // another row each time, so a pick left from the last map can't pass let got = null;
    for (let t = 0; t < 20 && (!t || got !== want); t++) { await sleep(200); got = await page.evaluate(REC => { const r = document.querySelector('.ivm ' + REC + ' .rcr.on .rcn'); return r && r.textContent; }, REC); }   // it lights up once the map has flown there
    if (process.env.SH) await shot(`re-${EM ? 'on' : 'off'}-${v}`);
    ok(`${v}: tab`, a.tab && a.inside, a.view); ok(`${v}: list opens`, b.list && b.rows > 5 && b.inside, b.rows + ' rows'); ok(`${v}: a row picks its note`, !!want && want === got, `${want} → ${got}`);
    await click(REC + ' .ivm-x'); await sleep(400); await flip(); await sleep(300); const d = await M(); ok(`${v}: switched off`, !d.tab && !d.list); await flip(); await sleep(300); }
  if (process.env.SYNC) { await click('#follownote'); await click('.rectab'); await sleep(700); const want = await page.evaluate(REC => { const r = document.querySelectorAll('.ivm ' + REC + ' .rcr')[20], t = r.querySelector('.rcn').textContent; r.click(); return t; }, REC); await sleep(1800);
    const open = await page.evaluate(() => app.workspace.getLeavesOfType('markdown').map(l => l.view.file && l.view.file.basename)); ok('Sync on: a row opens its note in a tab', open.includes(want), `${want} → ${open}`); if (process.env.SH) await shot('re-sync'); await click(REC + ' .ivm-x'); await sleep(400); }
  if (process.env.NARROW) { await page.evaluate(() => { document.querySelector('.ivm').style.width = '700px'; window.dispatchEvent(new Event('resize')); }); await sleep(2000); const a = await M(); ok('700px: tab, tucked', a.tab && !a.list); await click('.rectab'); await sleep(700); ok('700px: list opens', (await M()).list); }
  ok('no errors', !errs.length, errs.slice(0, 3).join(' | ')); console.log(bad ? `${bad} FAILED` : 'all passed'); };
