// The Legend and Animations open together: Animations sits right above the Legend, their left edges in line, clear of Recents and Links, with or without the primary note open
// EDITM=1 opens the primary note first; WIDTHS lists pane widths to try (0 is the whole window); TAG names the shots
module.exports = async ({ page, sleep, shot }) => {
  page.setDefaultTimeout(5000); const TAG = process.env.TAG || 'ls', EDITM = process.env.EDITM === '1', WIDTHS = (process.env.WIDTHS || '0,1100,900').split(',').map(Number); let bad = 0;
  const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); }, S = JSON.stringify;
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(ed => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-hudl'] = true; s['iv-hudr'] = true; s['iv-editm'] = ed; }, EDITM);
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3000); for (let t = 0; t < 4; t++) { await page.locator('.ivm #q').fill('Home'); await sleep(700); await page.keyboard.press('Enter'); await sleep(1500); if (!EDITM || await page.evaluate(() => { const c = document.querySelector('.ivm-card-left'); return !!c && !c.hidden; })) break; }
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const click = async s => { await page.evaluate(s => document.querySelector('.ivm ' + s).click(), s); await sleep(700); }, isHid = s => page.evaluate(s => document.querySelector('.ivm ' + s).hidden, s);
  const legend = async open => { if (await isHid('#legtab') !== open) await click(open ? '#legtab' : '#legend'); }, dock = async open => { if (await isHid('#anitab') !== open) await click(open ? '#anitab' : '#animdock .acol'); };
  const look = () => page.evaluate(() => { const m = document.querySelector('.ivm #main').getBoundingClientRect(), o = { H: Math.round(m.height) };
    for (const [k, s] of [['leg', '#legtab'], ['ani', '#anitab'], ['tr', '.trtab'], ['legend', '#legend'], ['dock', '#animdock'], ['rec', '.ivm-recents'], ['links', '.ivm-lkhud']]) { const e = document.querySelector('.ivm ' + s); o[k] = null;
      if (!e || e.hidden || !e.offsetParent || e.classList.contains('collapsed') || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); o[k] = { l: Math.round(r.left - m.left), r: Math.round(r.right - m.left), t: Math.round(r.top - m.top), b: Math.round(r.bottom - m.top) }; } return o; });
  const hits = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const stacked = (n, a) => { ok(`${n}: Animations right above the Legend`, a.dock && a.legend && a.legend.t - a.dock.b === 8, S([a.dock, a.legend])); ok(`${n}: left edges in line`, a.dock && a.legend && a.dock.l === a.legend.l); ok(`${n}: on the map, with room to use it`, a.dock && a.dock.t >= 0 && a.dock.b - a.dock.t >= 170, S(a.dock)); ok(`${n}: clear of Recents and Links`, !hits(a.dock, a.rec) && !hits(a.dock, a.links), S([a.rec, a.links])); };
  for (const w of WIDTHS) { await page.evaluate(w => { document.querySelector('.ivm').parentElement.style.maxWidth = w ? w + 'px' : ''; }, w); await sleep(900); const n = w || 'wide';
    await dock(true); await legend(true); await page.mouse.move(700, 200); await sleep(400); await shot(`${TAG}-${n}-both`); stacked(n, await look());
    await legend(false); let a = await look(); await shot(`${TAG}-${n}-dock`); ok(`${n}: Legend tucked, Animations covers no tab`, a.dock && !hits(a.dock, a.leg) && !hits(a.dock, a.tr), S([a.dock, a.leg, a.tr]));
    await dock(false); await legend(true); await dock(true); stacked(`${n}, Animations opened last`, await look()); }
  // the Legend's height changes with the map, and as its long explanation unfolds: Animations follows it
  await page.evaluate(() => { document.querySelector('.ivm').parentElement.style.maxWidth = ''; }); await sleep(900);
  for (const v of (process.env.VIEWS || 'gocompass,gotree,gocockpit').split(',')) { if (!await page.evaluate(v => { const b = document.querySelector('.ivm #' + v); if (b) b.click(); return !!b; }, v)) { ok(v, false, 'no such button'); continue; }
    await sleep(2500); await shot(`${TAG}-${v}`);
    if (v === 'gocockpit') { await legend(false); const t = await look(); await legend(true); await sleep(400); const o = await look(); ok('Starship: Animations stays put, the Legend under the ship open or not', t.dock && o.dock && Math.abs(t.dock.b - o.dock.b) <= 1, S([t.dock, o.dock])); continue; }
    stacked(v, await look());
    if (await page.evaluate(() => { const d = document.querySelector('.ivm #legend details'); if (d) d.open = true; return !!d; })) { await sleep(400); await shot(`${TAG}-${v}-about`); stacked(v + ', explanation open', await look()); } }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
