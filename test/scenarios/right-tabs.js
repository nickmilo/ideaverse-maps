// the right edge's tucked Recents and Links tabs: Links level with its popup's top line, Recents right above it, both clear of the zoom buttons and the Starship's overview map
// MODE=map (default) or ship; any vault with a well-linked Home note
module.exports = async ({ page, sleep, shot }) => {
  const SHIP = process.env.MODE === 'ship', TAG = process.env.TAG || 'rt'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(() => { app.plugins.plugins['ideaverse-maps'].data.state['iv-hudl'] = true; });   // Display → HUD links, off by default
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(4000); await page.locator('.ivm #q').fill('Home'); await sleep(600); await page.keyboard.press('Enter'); await sleep(2000);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  if (SHIP) { await page.evaluate(() => document.querySelector('.ivm #gocockpit').click()); await sleep(3000); }
  const M = () => page.evaluate(() => { const R = document.querySelector('.ivm'), m = R.querySelector('main').getBoundingClientRect(); const box = e => { if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.height ? { t: Math.round(r.top - m.top), b: Math.round(r.bottom - m.top), l: Math.round(r.left - m.left), r: Math.round(r.right - m.left) } : null; };
    const line = s => { const e = R.querySelector(s); return e && !e.hidden ? box(e.querySelector('svg.rcbg path')) : null; }, ck = R.querySelector('.ivm-cockpit canvas'); let mini = null;
    if (R.dataset.view === 'cockpit' && ck) { const c = box(ck), W = c.r - c.l, H = c.b - c.t, nar = W < 700 || H < 520, w = nar ? 104 : 140, h = nar ? 74 : 100, y = nar ? (H < 520 && W >= 700 ? H - h - 8 : 50) : H - h - 12; mini = { t: c.t + y, b: c.t + y + h, l: c.l + W - w - 12, r: c.l + W - 12 }; }   /* as the Ship draws it */
    return { size: `${R.dataset.view} ${Math.round(m.width)}x${Math.round(m.height)}`, rec: box(R.querySelector('.rectab')), lk: box(R.querySelector('.hudtab')), ed: box(R.querySelector('.edtab-right')), recP: line('.ivm-recents:not(.ivm-lkhud)'), lkP: line('.ivm-lkhud'), zoom: box(R.querySelector('.zoom')), mini }; });
  const click = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (e && !e.hidden) e.click(); }, s), S = JSON.stringify;
  const tuck = async () => { await click('.ivm-recents:not(.ivm-lkhud) .ivm-x'); await click('.ivm-lkhud .ivm-x'); await sleep(500); };
  const hits = (a, b) => !!a && !!b && a.t < b.b && b.t < a.b && a.l < b.r && b.l < a.r;
  for (const [w, h] of [[1400, 0], [1000, 0], [690, 0], [560, 0], [690, 520], [1000, 480]]) {
    await page.evaluate(([w, h]) => { const s = document.querySelector('.ivm').style; s.width = w + 'px'; s.height = h ? h + 'px' : ''; }, [w, h]); await sleep(900); await tuck();
    const a = await M(); await shot(`${TAG}-${w}x${h}`); console.log(S(a));
    if (!a.rec || !a.lk) { ok(a.size + ': both tabs show', false); continue; }
    ok(a.size + ': Recents right above Links', a.lk.t - a.rec.b >= 4 && a.lk.t - a.rec.b <= 8, `gap ${a.lk.t - a.rec.b}`);
    for (const [n, x] of [['zoom buttons', a.zoom], ['overview map', a.mini]]) ok(a.size + ': clear of the ' + n, !hits(a.rec, x) && !hits(a.lk, x));
    await click('.hudtab'); await sleep(700); const b = await M();
    const low = a.zoom.t - 8 - (a.lk.b - a.lk.t);   // the lowest it can sit: in a short pane the popup starts beside the zoom buttons, so the tab stops above them
    ok(a.size + ": Links' tab level with its popup's top line" + (b.lkP && b.lkP.t > low ? ', or as low as fits' : ''), b.lkP && Math.abs(a.lk.t - Math.min(b.lkP.t, low)) <= 6, `tab ${a.lk.t}, popup ${b.lkP && b.lkP.t}`); await shot(`${TAG}-${w}x${h}-open`);
    ok(a.size + ": Recents' tab stays put as Links opens", b.rec && b.rec.t === a.rec.t); await tuck();
    await click('.rectab'); await sleep(700); const c = await M(); ok(a.size + ": Links' tab stays put as Recents opens", c.lk && c.lk.t === a.lk.t, `${a.lk.t} → ${c.lk && c.lk.t}`); await tuck(); }
  /* both open at once sets Links' slot by Recents' real height: the tabs follow it */
  await page.evaluate(() => { const s = document.querySelector('.ivm').style; s.width = '1400px'; s.height = ''; }); await sleep(700);
  await click('.rectab'); await click('.hudtab'); await sleep(1200); const p = await M(); await tuck(); const q = await M();
  ok('after both were open: still level, Recents above', p.lkP && q.lk && q.rec && Math.abs(q.lk.t - p.lkP.t) <= 6 && q.lk.t - q.rec.b === 6, `tab ${q.lk && q.lk.t}, popup ${p.lkP && p.lkP.t}`);
  if (!SHIP) { /* the support note's tab, tucked under Links */
    await click('.hudtab'); await sleep(700); await page.locator('.ivm-lkhud .lkr').first().click({ modifiers: ['ControlOrMeta', 'Alt'] }); await sleep(2000); await tuck();
    await page.locator('.cardcol:visible', { hasText: '›' }).last().click(); await sleep(900);
    for (const h of [0, 520, 460]) { await page.evaluate(h => { document.querySelector('.ivm').style.height = h ? h + 'px' : ''; }, h); await sleep(900); const e = await M(); await shot(`${TAG}-support-${h}`); console.log(S(e));
      ok(`support note's tab, ${h || 'full'} height: Recents, Links, then it, none touching, over the zoom buttons`, e.rec && e.lk && e.ed && e.lk.t >= e.rec.b + 4 && e.ed.t >= e.lk.b + 4 && e.ed.b <= e.zoom.t); } }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
