// Settings → Sensemakers: rows of leanings and three strengths, and an open map that follows them. Makes its own notes, so any vault will do.
// MOB=1 runs it in phone emulation; PART=1 (rows and dragging) or PART=2 (adding, order, strengths) runs half
module.exports = async ({ page: main, sleep }) => {
  let page = main, bad = 0; const part = n => !process.env.PART || +process.env.PART === n; const J = JSON.stringify, mob = !!process.env.MOB, shot = async (n, p = page) => { await p.screenshot({ path: `${process.env.SHOTS}/lean-${mob ? 'phone' : 'desk'}-${n}.png` }); };
  const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, p ? '' : J(more)); };
  await main.evaluate(async () => { const V = app.vault, mk = async (p, t) => { const d = p.split('/').slice(0, -1).join('/'); if (d && !V.getAbstractFileByPath(d)) await V.createFolder(d); if (!V.getAbstractFileByPath(p)) await V.create(p, t); };
    const tag = (t, x = 'Some words.') => `---\ntags: [${t}]\n---\n${x}\n`;
    await mk('Lean/Zed one.md', tag('🗃️Zettel/🌱Seed', '[[Emm one]]')); await mk('Lean/Zed two.md', tag('🗃️Zettel/🌲Evergreen')); await mk('Lean/Emm one.md', tag('🗺️MOC', '# A\n- [[Zed one]]\n- [[Zed two]]'));
    await mk('Lean/Pro logged.md', tag('🚀Project, 📅Log')); await mk('Lean/Only log.md', tag('📅Log')); await mk('Lean/Deep/Inside.md', 'Plain words.'); await mk('2 - Areas/Health.md', 'Plain words.');
    const p = app.plugins.plugins['ideaverse-maps'], s = p.settings; s.senseLean = [{ on: '#🚀Project', x: 8, y: 3 }]; await p.saveSettings(); });
  await main.evaluate(async () => { for (let i = 0; i < 80 && !(app.metadataCache.getCache('Lean/Pro logged.md') || {}).frontmatter; i++) await new Promise(r => setTimeout(r, 250)); }); await sleep(1500);   // read by Obsidian first, so its tags are known
  const go = path => main.evaluate(path => { const s = app.setting; if (s.openPagePath) s.openPagePath('ideaverse-maps', path ? [path] : []); }, path).then(() => sleep(400));   // Obsidian 1.13+: the page a setting is on; before, they're all on one
  if (mob) { await main.evaluate(() => app.emulateMobile(true)); await sleep(2500); await main.setViewportSize({ width: 412, height: 900 }); await sleep(500); }
  await main.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); await main.waitForSelector('.ivm canvas', { timeout: 60000 }); await sleep(1200);
  await main.evaluate(() => document.querySelector('.ivm #vseg button[data-v="sense"]').click()); await sleep(1500);
  const at = t => main.evaluate(t => app.workspace.getLeavesOfType('ideaverse-maps')[0].view.debug.__ivSense.at(t), t), S = k => main.evaluate(k => app.plugins.plugins['ideaverse-maps'].settings[k], k);
  ok('the map is on Sensemakers', (await main.evaluate(() => document.querySelector('.ivm').dataset.view)) === 'sense'); ok('a row counts', (await at('Pro logged')).x > .3, await at('Pro logged'));
  await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); }); await sleep(1500); await go('Sensemakers');
  for (const q of main.context().pages()) if (await q.locator('.ivm-leans').count().catch(() => 0)) page = q;   // newer Obsidians open settings in their own window
  console.log('settings in their own window:', page !== main);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.ivm-lean')].map(e => [e.querySelector('input[type=text]').value, ...[...e.querySelectorAll('input[type=range]')].map(r => +r.value), e.querySelector('.ivm-lean-q').textContent, e.querySelector('.ivm-miss').textContent]));
  const btn = t => page.locator('.setting-item button', { hasText: new RegExp('^' + t + '$') }), row = on => page.locator('.ivm-lean').nth(0).locator('xpath=..').locator('.ivm-lean').filter({ has: page.locator('.ivm-lean-top') }).nth(on);
  const idx = async on => (await rows()).findIndex(r => r[0] === on), text = i => row(i).locator('input[type=text]'), range = (i, k) => row(i).locator('input[type=range]').nth(k);
  // moved by keyboard, the way a slider takes it: Home/End to an end, then steps
  const slide = async (l, v) => { await l.scrollIntoViewIfNeeded(); await l.focus(); await l.press('Home'); const lo = +await l.getAttribute('min'), st = +await l.getAttribute('step') || 1; for (let q = lo; q < v; q += st) await l.press('ArrowRight'); await sleep(950); };
  await page.locator('.ivm-leans').scrollIntoViewIfNeeded();
  ok('the saved row shows', J(await rows()) === J([['#🚀Project', 8, 3, 'Producer', '']]), await rows());

  await btn('Suggest rows').click(); await sleep(1500); { const r = await rows(), i = async t => (await idx(t)); console.log('rows:', J(r.map(x => x[0])));
    ok('suggested: zettels in Creative', J(r[await i('#🗃️Zettel')].slice(1)) === J([6, -5, 'Creative', '']), r); ok('suggested: a project comes before a log', await i('#🚀Project') < await i('#📅Log'), r); ok('suggested folders come after tags', r.slice(await i('2 - Areas')).every(x => !x[0].startsWith('#')), r); ok('no nested tags', !r.some(x => x[0].startsWith('#') && x[0].includes('/')), r); }
  ok('the open map followed, no reload', (await at('Zed two')).q === 'Creative', await at('Zed two')); ok('a logged project is a project first', (await at('Pro logged')).x > .3, await at('Pro logged')); ok('only a log: Inner Guide', (await at('Only log')).q === 'Inner Guide', await at('Only log'));
  { const n = (await rows()).length; await btn('Suggest rows').click(); await sleep(400); ok('Suggest rows again adds nothing', (await rows()).length === n, await rows()); }
  await page.locator('.ivm-leans').evaluate(e => e.scrollIntoView({ block: 'start' })); await sleep(300); await shot('rows');

  if (part(1)) {
  // a slider moves the notes, and the row and the note panel say where to
  { const z = await idx('#🗃️Zettel'), was = await at('Zed two'); await slide(range(z, 0), -9); const r = (await rows())[z], now = await at('Zed two'); ok('row says Inner Guide', r[1] === -9 && r[3] === 'Inner Guide', r); ok('the note moved on the map', now.q === 'Inner Guide' && now.px < was.px - 50 && now.off < 1, [was, now]);
    await sleep(500); const d = await main.evaluate(async () => (await app.plugins.plugins['ideaverse-maps'].loadData()).settings.senseLean.find(r => r.on === '#🗃️Zettel')); ok('saved to disk', d && d.x === -9 && d.y === -5, d); await slide(range(z, 0), 6); }
  // dragging with the mouse moves the map before you let go
  { const z = await idx('#🗃️Zettel'), l = range(z, 0); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(), y = b.y + b.height / 2, X = f => b.x + b.width * f; if (!mob) { await page.mouse.move(X(.8), y); await page.mouse.down(); await page.mouse.move(X(.5), y, { steps: 4 }); await page.mouse.move(X(.1), y, { steps: 4 }); await sleep(1300); const q = (await at('Zed two')).q; await page.mouse.up(); ok('the map follows while dragging', q === 'Inner Guide', q); await slide(l, 6); } }
  // Sync's file read before the save goes out: what you just set stays, and so does what another device changed
  { const z = await idx('#🗃️Zettel'); await range(z, 0).evaluate(e => { e.value = -4; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const early = await main.evaluate(async () => { const p = app.plugins.plugins['ideaverse-maps'], load = p.loadData, d = await p.loadData(); d.settings.exclude = ['FromElsewhere']; p.loadData = async () => d; const x = d.settings.senseLean.find(r => r.on === '#🗃️Zettel').x; try { await p.onExternalSettingsChange(); } finally { p.loadData = load; } return x; }); await sleep(2500);
    const d = await main.evaluate(async () => { const s = (await app.plugins.plugins['ideaverse-maps'].loadData()).settings; return [s.senseLean.find(r => r.on === '#🗃️Zettel').x, s.exclude]; }); ok('a Sync read mid-change keeps the change', early === 6 && d[0] === -4 && (await rows())[z][1] === -4, [early, d, (await rows())[z]]); ok('and the other device\'s change', J(d[1]) === J(['FromElsewhere']), d);
    await slide(range(z, 0), 6); }
  }
  if (part(2)) {
  // add a row for a folder, with suggestions as you type; a name that isn't there warns
  await btn('Add a row').click(); await sleep(300); { const i = (await rows()).length - 1, l = text(i); ok('a new row is ready to type in', await l.evaluate(e => e.ownerDocument.activeElement === e)); await page.keyboard.type('leandeep', { delay: 15 }); await sleep(600);
    const s = await page.evaluate(() => [...document.querySelectorAll('.suggestion-container .suggestion-item')].map(e => e.textContent)); ok('folders are offered', s.includes('Lean/Deep'), s); await page.keyboard.press('Enter'); await sleep(300); ok('picked, no warning', J((await rows())[i]) === J(['Lean/Deep', 0, 0, 'Neutral', '']), (await rows())[i]);
    await slide(range(i, 0), 10); await slide(range(i, 1), -10); ok('a folder leans too', (await at('Inside')).q === 'Creative', await at('Inside')); await l.fill('#nosuch'); await sleep(300); ok('warns about a tag nobody uses', /#nosuch/.test((await rows())[i][4]), (await rows())[i]); await l.press('Escape').catch(() => {});
    if (!await page.locator('.ivm-leans').count()) { await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); }); await sleep(800); await go('Sensemakers'); }
    await row(i).locator('.clickable-icon').nth(1).click(); await sleep(400); ok('removed', !(await rows()).some(r => r[0] === '#nosuch'), await rows()); }
  // the first row wins: a log moved above projects takes the logged project
  { for (let g = 0; g < 12 && await idx('#📅Log') > await idx('#🚀Project'); g++) await row(await idx('#📅Log')).locator('.clickable-icon').nth(0).click(); await sleep(1200); ok('Log moved above Project', await idx('#📅Log') < await idx('#🚀Project'), await rows()); ok('now the log wins', (await at('Pro logged')).q === 'Inner Guide', await at('Pro logged')); }

  // the three strengths, and back to the default
  for (const [name, key, v] of [["How it's written", 'senseWriting', 200], ['Pull toward linked notes', 'sensePull', 0], ['Even spacing', 'senseSpread', 0]]) { const st = page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: new RegExp('^' + name + '$') }) }), def = await S(key), was = await at('Zed one');
    await slide(st.locator('input[type=range]'), v); ok(`${name}: set and shown`, (await S(key)) === v / 100 && (await st.locator('.ivm-pct').textContent()) === v + '%', [await S(key), await st.locator('.ivm-pct').textContent()]); const now = await at('Zed one'); ok(`${name}: the map moved`, Math.hypot(now.px - was.px, now.py - was.py) > .5, [was, now]);
    if (key === 'sensePull') await shot('strengths'); await st.locator('.clickable-icon').click(); await sleep(900); ok(`${name}: back to the default`, (await S(key)) === def, await S(key)); }
  }
  { const wide = await page.evaluate(() => { const out = []; for (const e of document.querySelectorAll('.ivm-lean, .ivm-lean *')) if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.tagName !== 'INPUT') out.push(e.className + ':' + e.textContent.slice(0, 30)); return out; }); ok('nothing spills out of a row', !wide.length, wide); }

  await main.evaluate(() => app.setting.close()); await sleep(500);
  if (!mob) { await main.evaluate(() => app.workspace.getLeavesOfType('ideaverse-maps')[0].view.debug.__ivSense.pick('Zed two')); await sleep(1500); const why = await main.evaluate(() => { const e = [...document.querySelectorAll('.whybox')].find(e => /Why (Creative|Synth|Prod|Inner)/.test(e.textContent)); return e ? e.textContent.replace(/\s+/g, ' ') : ''; }); console.log('panel:', why.slice(0, 260) || 'not shown in this layout'); if (why) ok('the panel names your leaning', /your leaning for #🗃️Zettel/.test(why), why); }
  await shot('map', main);
  console.log(bad ? `${bad} FAILED` : 'all ok');
};
