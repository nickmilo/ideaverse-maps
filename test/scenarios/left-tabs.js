// With the primary note open, the left edge's tabs (Legend, Animations, Trail) sit along its right edge, and what they open opens beside it
// MODE=map or ship; PART=1 (tabs, resizing), 2 (what they open, the support note, no room, the Holodeck), 3 (smaller panes, Links open); TAG names the shots
module.exports = async ({ page, sleep, shot }) => {
  page.setDefaultTimeout(5000); const TAG = process.env.TAG || 'lt', SHIP = process.env.MODE === 'ship', PART = process.env.PART || '1'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(() => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-hudl'] = true; s['iv-editm'] = true; });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3000); for (let t = 0; t < 4; t++) { await page.locator('.ivm #q').fill('Home'); await sleep(700); await page.keyboard.press('Enter'); try { await page.waitForSelector('.ivm-card-left:not([hidden]) .cardt', { timeout: 6000 }); break; } catch (e) { /* the map is still being drawn */ } }
  await sleep(1500);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const click = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (e && !e.hidden) e.click(); return !!e; }, s), press = async s => { await page.locator('.ivm ' + s).click(); await sleep(700); }, away = () => page.mouse.move(900, 300);
  if (await page.evaluate(() => document.querySelector('.ivm #anitab').hidden)) { await click('#animdock .acol'); await sleep(400); }
  if (await page.evaluate(() => document.querySelector('.ivm #legtab').hidden)) { await click('#legend'); await sleep(400); }
  await click('#trail .trcol'); await sleep(700);
  /* boarding after the trail is tucked: the Starship's layer is then the newer one, so a tie would hide the tab */
  if (SHIP) { await page.evaluate(() => document.querySelector('.ivm #gocockpit').click()); await sleep(3000); }
  await away();
  // where things are, from the map's left edge, and how much of each you can see and click
  const look = () => page.evaluate(() => { const m = document.querySelector('.ivm #main').getBoundingClientRect(), o = { view: document.querySelector('.ivm').dataset.view, W: Math.round(m.width) };
    for (const [k, s] of [['card', '.ivm-card-left'], ['sup', '.ivm-card-right'], ['leg', '.ivm #legtab'], ['ani', '.ivm #anitab'], ['tr', '.ivm .trtab'], ['ed', '.ivm .edtab-left'], ['legend', '.ivm #legend'], ['dock', '.ivm #animdock']]) {
      const e = document.querySelector(s); o[k] = null; if (!e || e.hidden || !e.offsetParent || e.classList.contains('collapsed') || getComputedStyle(e).visibility === 'hidden') continue;
      const r = e.getBoundingClientRect(); let n = 0; for (let a = 0; a < 10; a++) for (const f of [.15, .5, .85]) { const h = document.elementFromPoint(r.left + r.width*(a + .5)/10, r.top + r.height*f); if (h && e.contains(h)) n++; }
      o[k] = { l: Math.round(r.left - m.left), r: Math.round(r.right - m.left), t: Math.round(r.top - m.top), b: Math.round(r.bottom - m.top), seen: Math.round(n/.3) }; } return o; });
  /* the Starship covers the Legend and Animations tabs on purpose; the trail's stays */
  const tabs = SHIP ? ['tr'] : ['leg', 'ani', 'tr'], S = JSON.stringify;
  const beside = (name, a) => ok(name, !!a.card && tabs.every(q => a[q] && Math.abs(a[q].l - a.card.r) <= 1 && a[q].seen === 100), S(tabs.map(q => a[q])) + ' card ' + S(a.card));
  const home = (name, a) => ok(name, !a.card && tabs.every(q => a[q] && a[q].l === 0 && a[q].seen === 100), S(tabs.map(q => a[q])));
  const hits = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  let a = await look(); ok('the view asked for', (a.view === 'cockpit') === SHIP, a.view); await shot(`${TAG}-open`); beside("open: the tabs sit whole along the note's edge", a);
  if (PART === '1') {
    const g = await page.locator('.ivm-card-left .cardgrip').boundingBox(); await page.mouse.move(g.x + 4, g.y + 300); await page.mouse.down(); await page.mouse.move(g.x - 60, g.y + 300, { steps: 6 }); await page.mouse.move(g.x - 116, g.y + 300, { steps: 6 });
    const d = await look(); ok('dragging: the note got narrower', d.card.r < a.card.r - 80, `${a.card.r} to ${d.card.r}`); beside('dragging: the tabs follow', d); await page.mouse.up(); await away(); await sleep(300); await shot(`${TAG}-dragged`); beside('dragged: still there', await look());
    await page.locator('.ivm-card-left .cardcol').click(); await sleep(700); await away(); await shot(`${TAG}-tucked`); home("tucked: back at the map's edge", await look());
    await press('.edtab-left'); beside('opened from its tab: beside it again', await look());
    await press('.trtab'); ok("the trail's tab brings the trail back", await page.evaluate(() => { const t = document.querySelector('.ivm #trail'); return !t.hidden && t.offsetHeight > 0; })); await click('#trail .trcol'); await sleep(700); beside('trail tucked again', await look());
    await page.locator('.ivm-card-left .cardx').click(); await sleep(900); a = await look(); ok('closed: the tabs are back at the edge, and the trail is gone with its note', !a.card && !a.tr && (SHIP || (a.leg.l === 0 && a.ani.l === 0)), S([a.leg, a.ani, a.tr]));
  } else {
    const clear = (name, a, k) => ok(name, a[k] && a[k].l >= a.card.r && a[k].seen === 100 && (!a.sup || a[k].r <= a.sup.l) && a[k].r <= a.W && a[k].t >= 0, S(a[k]) + (a.sup ? ' support note at ' + a.sup.l : ''));
    const both = async (n) => { await press('#anitab'); a = await look(); await shot(`${TAG}-${n}-dock`); clear(`${n}: Animations opens clear`, a, 'dock'); ok(`${n}: Animations sits 14px from the note`, a.dock && a.dock.l - a.card.r === 14, a.dock && a.dock.l - a.card.r); ok(`${n}: Animations covers no tab`, !hits(a.dock, a.leg) && !hits(a.dock, a.tr));
      await press('#legtab'); await away(); await sleep(400); a = await look(); await shot(`${TAG}-${n}-both`); clear(`${n}: the Legend opens clear`, a, 'legend'); clear(`${n}: Animations still clear`, a, 'dock'); ok(`${n}: their left edges line up`, a.dock && a.legend && a.dock.l === a.legend.l, `${a.dock && a.dock.l} ${a.legend && a.legend.l}`); ok(`${n}: they don't overlap`, !hits(a.dock, a.legend), `${S(a.dock)} ${S(a.legend)}`);
      await click('#animdock .acol'); await sleep(500); a = await look(); ok(`${n}: Animations' tab above the open Legend`, a.ani && a.ani.seen === 100 && !hits(a.ani, a.legend), S(a.ani)); await click('#legend'); await sleep(600); };
    const wide = async w => { await page.evaluate(w => { document.querySelector('.ivm').style.width = w ? w + 'px' : ''; }, w); await sleep(900); };
    if (PART === '3') { for (const w of [1100, 900, 700]) { await wide(w); a = await look(); beside(`${w}: tabs beside the note`, a); await both(String(w)); } console.log(bad ? `${bad} FAILED` : 'all passed'); return; }
    await both('wide'); await page.locator('.ivm-lkhud .lkr').first().click({ modifiers: ['ControlOrMeta', 'Alt'] }); await sleep(2000); a = await look(); ok('a support note is open', !!a.sup); beside('support note open: tabs as before', a); await both('support');
    await wide(900); a = await look(); await shot(`${TAG}-tight`); ok('no room between the two notes: the tabs hide', a.card && a.sup && tabs.every(q => !a[q]), S([a.card, a.sup, a.leg]));
    await wide(0); beside('wide again: back beside the note', await look()); await page.locator('.ivm-card-right .cardx').click(); await sleep(700);
    await page.locator('.ivm-card-left .cardholo').click(); await sleep(1200); a = await look(); await shot(`${TAG}-holo`); const at = await page.evaluate(() => Math.round(document.querySelector('.ivm #legtab').getBoundingClientRect().left - document.querySelector('.ivm #main').getBoundingClientRect().left)); ok('Holodeck: tabs stay at the edge', at === 0, at);
    await page.locator('.ivm-card-left .cardholo').click(); await sleep(900); beside('out of the Holodeck: beside the note', await look()); }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
