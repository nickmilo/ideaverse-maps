// The gear's settings fit the window: a menu longer than the room below it scrolls to its last row, with the wheel, and the map behind holds still
// H=<window heights>, VIEWS=<comma list of data-v, or ship for the Starship>; any vault with a Home note
module.exports = async ({ page, sleep, shot }) => {
  const TAG = process.env.TAG || 'msf'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3500); await page.locator('.ivm #q').fill('Home'); await sleep(600); await page.keyboard.press('Enter'); await sleep(1500); await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const M = () => page.evaluate(() => { const m = document.querySelector('.ivm #mapopts'), r = m.getBoundingClientRect(), host = document.querySelector('.ivm').getBoundingClientRect(), cs = getComputedStyle(m);
    const leaf = [...m.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; }), low = Math.max(...leaf.map(e => e.getBoundingClientRect().bottom)), right = Math.max(...leaf.map(e => e.getBoundingClientRect().right));
    return { hidden: m.hidden, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), low: Math.round(low), over: Math.round(right - r.right), ivm: Math.round(host.bottom), win: innerHeight, sh: m.scrollHeight, ch: m.clientHeight, st: Math.round(m.scrollTop), sw: m.scrollWidth - m.clientWidth, ov: cs.overflowY, mh: cs.maxHeight }; });
  const pos = () => page.evaluate(() => { const d = app.workspace.getLeavesOfType(app.workspace.activeLeaf.view.getViewType())[0].view.debug, k = d.__k ? d.__k() : 0, p = d.__ckp ? d.__ckp() : {}; return JSON.stringify([k, p.P, p.zl]); });
  for (const v of (process.env.VIEWS || 'ship,stars').split(',')) {
    await page.evaluate(v => { const b = document.querySelector(`.ivm #vseg button[data-v="${v}"]`) || document.querySelector('.ivm #' + v); if (b) b.click(); }, v === 'ship' ? 'stars' : v); await sleep(2000);
    if (v === 'ship') { await page.evaluate(() => { if (document.querySelector('.ivm').dataset.view !== 'cockpit') document.querySelector('.ivm #gocockpit').click(); }); await sleep(5000); }
    for (const h of (process.env.H || '950,700,520').split(',').map(Number)) {
      await page.evaluate(h => { document.querySelector('.ivm').parentElement.style.height = h + 'px'; }, h); await sleep(500);
      const g = await page.evaluate(() => { const b = document.querySelector('.ivm #mapsetbtn'), m = document.querySelector('.ivm #mapopts'); if (m.hidden) b.click(); return !m.hidden; }); await sleep(500);
      const a = await M(), T = `${v} at ${h}`; await shot(`${TAG}-${v}-${h}-a`); if (!g) { ok(T + ': settings open', false); continue; }
      ok(T + ': the menu ends inside the map', a.bottom <= Math.min(a.ivm, a.win) + 1, JSON.stringify(a)); ok(T + ': nothing sticks out sideways', a.over <= 1 && a.sw <= 1, `${a.over}, ${a.sw}`);
      const p0 = await pos(); await page.mouse.move(a.left + a.w / 2, Math.min(a.bottom, a.win) - 60); for (let q = 0; q < 14; q++) { await page.mouse.wheel(0, 100); await sleep(30); } await sleep(700); const b = await M(); await shot(`${TAG}-${v}-${h}-b`);
      ok(T + ': the last row can be reached', b.low <= Math.min(b.bottom, b.win) + 1, `scrolled ${b.st}, last row ends at ${b.low}, menu at ${b.bottom}`); ok(T + ': the map holds still', (await pos()) === p0);
      await page.keyboard.press('Escape'); await page.evaluate(() => { const m = document.querySelector('.ivm #mapopts'); if (!m.hidden) document.querySelector('.ivm #mapsetbtn').click(); }); await sleep(300); } }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
