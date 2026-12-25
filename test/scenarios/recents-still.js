// Recents holds still when Links opens under it or tucks away: same top, width, rows, and scroll, and neither list ever shows a scrollbar
// VIEW=stars (default) or another map's name, MODE=ship for the Starship, ARC=1 for HUD shape: Curved; any vault with a well-linked Home note and more than 10 notes
module.exports = async ({ page, sleep, shot }) => {
  const SHIP = process.env.MODE === 'ship', TAG = process.env.TAG || 'rs'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(arc => { Object.assign(app.plugins.plugins['ideaverse-maps'].data.state, { 'iv-hudl': true, 'iv-hudarc': arc }); }, !!process.env.ARC);   // Display → HUD links, off by default
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(4000); await page.locator('.ivm #q').fill('Home'); await sleep(600); await page.keyboard.press('Enter'); await sleep(2000);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.evaluate(v => document.querySelector(`.ivm #vseg button[data-v="${v}"]`).click(), process.env.VIEW || 'stars'); await sleep(2500);
  if (SHIP) { await page.evaluate(() => document.querySelector('.ivm #gocockpit').click()); await sleep(3000); }
  const click = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (e && !e.hidden) e.click(); }, s);
  const REC = '.ivm-recents:not(.ivm-lkhud)', M = () => page.evaluate(REC => { const P = document.querySelector('.ivm ' + REC), L = document.querySelector('.ivm .ivm-lkhud'), b = P.querySelector('.rcl'), lb = L.querySelector('.rcl'), pr = P.getBoundingClientRect(), br = b.getBoundingClientRect(), n = v => Math.round(v * 10) / 10;
    return { view: document.querySelector('.ivm').dataset.view, top: n(pr.top), left: n(pr.left), w: P.offsetWidth, h: n(pr.height), bar: b.offsetWidth - b.clientWidth, lbar: lb ? lb.offsetWidth - lb.clientWidth : 0, over: b.scrollHeight - b.clientHeight, st: b.scrollTop, links: !L.hidden,
      rows: [...b.querySelectorAll('.rcr')].map(r => { const q = r.getBoundingClientRect(), a = r.querySelector('.rca'), e = r.firstElementChild.getBoundingClientRect(); return { name: r.querySelector('.rcn').textContent, y: n(q.top), x: n(e.left), ax: a ? n(a.getBoundingClientRect().right) : 0, inn: q.top >= br.top && q.bottom <= br.bottom }; }) }; }, REC);
  const cmp = (name, a, b) => { ok(name + ': panel top, left, and width', a.top === b.top && a.left === b.left && a.w === b.w, `${a.left},${a.top} w${a.w} → ${b.left},${b.top} w${b.w}`); ok(name + ': no scrollbar', !a.bar && !b.bar && !b.lbar, `${a.bar} → ${b.bar}, Links ${b.lbar}`); ok(name + ': scroll', a.st === b.st, `${a.st} → ${b.st}`);
    const far = b.rows.map((r, i) => [r, a.rows[i]]).filter(([r, q]) => r.inn && q && q.inn).map(([r, q]) => r.name !== q.name ? 999 : Math.max(Math.abs(r.x - q.x), Math.abs(r.y - q.y), Math.abs(r.ax - q.ax))); ok(name + ': rows in view stay put', far.length > 3 && Math.max(...far) <= 0.5, `${far.length} rows, moved up to ${Math.max(...far)}px`); };
  for (const h of [0, 600]) for (const st of [0, 40]) { await page.evaluate(h => { document.querySelector('.ivm').style.height = h ? h + 'px' : ''; }, h); await sleep(700);
    await click(REC + ' .ivm-x'); await click('.ivm-lkhud .ivm-x'); await sleep(500); await click('.rectab'); await sleep(900); await page.evaluate(([REC, st]) => { document.querySelector('.ivm ' + REC + ' .rcl').scrollTop = st; }, [REC, st]); await sleep(400);
    const T = `${h || 'full'} height, scrolled ${st}`, a = await M(); await shot(`${TAG}-${h}-${st}-1`); console.log(a.view, 'overflow', a.over, 'rows', a.rows.length, 'h', a.h);
    await click('.hudtab'); await sleep(1200); const b = await M(); await shot(`${TAG}-${h}-${st}-2`); ok(T + ': Links opened', b.links); cmp(T + ', Links opens', a, b);
    await click('.ivm-lkhud .ivm-x'); await sleep(900); cmp(T + ', Links tucks', b, await M()); }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
