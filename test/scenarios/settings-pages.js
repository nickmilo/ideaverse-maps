// Settings: a main page with a page behind each big section (Obsidian 1.13+), or one long page on older versions. Every setting is on it once, search finds them,
// and a redraw doesn't take the field you're typing in away. Makes its own notes, so any vault will do. MOB=1 runs it in phone emulation
module.exports = async ({ page: main, sleep }) => {
  let page = main, bad = 0; const J = JSON.stringify, mob = !!process.env.MOB, shot = async n => { await page.screenshot({ path: `${process.env.SHOTS}/pages-${process.env.TAG || (mob ? 'phone' : 'desk')}-${n}.png` }); };
  const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, p ? '' : J(more)); }, errs = [];
  for (const q of main.context().pages()) { q.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); q.on('pageerror', e => errs.push(e.message)); } main.context().on('page', q => { q.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); });
  const P = f => main.evaluate(`(async () => { const p = app.plugins.plugins['ideaverse-maps'], s = p.settings, t = p.settingTab; return (${f})(p, s, t); })()`);
  // as the plugin loads, before the vault is ready, the settings aren't read: their defaults come from the vault
  await main.evaluate(async () => { for (const n of ['Home.md', 'Maps/One.md']) { const d = n.split('/').slice(0, -1).join('/'); if (d && !app.vault.getAbstractFileByPath(d)) await app.vault.createFolder(d); if (!app.vault.getAbstractFileByPath(n)) await app.vault.create(n, '---\ntags: [🗃️Zettel, 🚀Project]\n---\nx'); } });
  ok('loading the plugin reads no settings', await main.evaluate(async () => { const P = app.plugins, id = 'ideaverse-maps', p = P.plugins[id]; await p.saveData({}); await P.disablePlugin(id); await P.enablePlugin(id); return P.plugins[id].data.settings === null; }));
  if (mob) { await main.evaluate(() => app.emulateMobile(true)); await sleep(2500); await main.setViewportSize({ width: 412, height: 900 }); await sleep(500); }
  await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); }); await sleep(1500);
  for (const q of main.context().pages()) if (await q.locator('.setting-item-name', { hasText: /^Rescan$/ }).count().catch(() => 0)) page = q;
  ok('and the defaults are found when it opens', await P('(p, s) => s.homeNotes[0] === "Home" && s.mapFolders.includes("Maps")'), await P('(p, s) => [s.homeNotes, s.mapFolders]'));
  // the tab's own rows: its container, or the open page's (Obsidian keeps other tabs' rows elsewhere)
  const names = () => page.evaluate(() => { const c = [...document.querySelectorAll('.vertical-tab-content')].filter(e => e.getClientRects().length).pop(); return [...c.querySelectorAll('.setting-item-name')].filter(e => e.getClientRects().length && e.textContent).map(e => e.textContent); });
  const WANT = {
    "What's on the map": ["Leave out", "Archive folder", "Hidden until picked", "Big maps only", "Date property", "Dates from files", "Markdown links"],
    "Idea Emergence levels": ["Home notes", "Map folders and tags", "Map collections", "Level 5 seats"],
    "Property names": ["Up", "Related", "Collections", "Rank", "Properties to plot"],
    "Emoji labels": ["Base", "Column"],
    "Sensemakers": ["Where each kind of note leans", "Add rows", "How it's written", "Pull toward linked notes", "Even spacing"],
    "PKM Planet": ["Map image", "Creator's Continent image"] }, KEYS = Object.keys(WANT);
  const pages = await main.evaluate(() => !!app.setting.openPagePath); console.log('sub-pages:', pages, await main.title());
  await shot('main');
  if (!pages) { const all = ['Rescan', ...KEYS.flatMap(k => k === 'Emoji labels' && WANT[k].length > 2 ? WANT[k] : [k, ...WANT[k]]), 'Finding your way', 'Way home note', 'Saved views folder']; ok('one long page, a heading for each section', J(await names()) === J(all), await names());
    await page.locator('.setting-item button', { hasText: /^Suggest rows$/ }).click(); await sleep(600); await page.locator('.ivm-leans').scrollIntoViewIfNeeded(); await shot('long'); }
  else {
    ok('the main page', J(await names()) === J(['Rescan', 'Your notes', ...KEYS.slice(0, 3), 'The maps', ...KEYS.slice(3), 'Finding your way', 'Way home note', 'Saved views folder']), await names());
    const click = async k => { await page.locator('.setting-item-name', { hasText: new RegExp('^' + k + '$') }).last().click(); await sleep(600); }, back = async () => { await page.keyboard.press('Escape'); await sleep(600); };
    for (const k of KEYS) { await click(k); ok(`${k}: its settings`, J(await names()) === J(WANT[k]), await names()); await shot(k.replace(/\W+/g, '-').toLowerCase()); if (mob) await main.evaluate(() => { app.setting.openPagePath('ideaverse-maps', []); }); else await back(); await sleep(500); ok(`${k}: and back`, (await names()).includes('Your notes'), await names()); }
    // search
    const found = q => main.evaluate(q => app.setting.searchIndex.search(q).filter(r => r.tab.id === 'ideaverse-maps').flatMap(r => r.results.map(x => [r.page && r.page.name || '', x.entry.definition.name])), q);
    if (await main.evaluate(() => !!(app.setting.searchIndex && app.setting.searchIndex.search))) for (const [q, want] of [['Even spacing', ['Sensemakers', 'Even spacing']], ['markdown links', ["What's on the map", 'Markdown links']], ['way home', ['', 'Way home note']]]) { const r = await found(q); ok(`search finds "${q}"`, r.some(x => J(x) === J(want)), r); }
    await main.evaluate(() => { app.setting.openPagePath('ideaverse-maps', ["What's on the map"]); }); await sleep(500);
  }
  // Obsidian asks for a redraw when it thinks data.json changed outside the app: nothing did, so the field you're in stays, cursor and all
  await P('async p => { p.settings; await p.saveSettings(); }');   // there is a data.json
  const f = page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: /^Archive folder$/ }) }).last().locator('input'); await f.click(); await f.fill(''); await page.keyboard.type('Map', { delay: 20 });
  const el = await f.elementHandle(), busy = () => el.evaluate(e => e.isConnected && e.ownerDocument.activeElement === e ? e.value : 'lost'); let writes = 0; await main.exposeFunction('__wrote', () => { writes++; });
  await main.evaluate(() => { const p = app.plugins.plugins['ideaverse-maps'], o = p.saveData; p.saveData = function (d) { window.__wrote(); return o.call(this, d); }; });
  await P('async (p, s, t) => { await p.onExternalSettingsChange(); t.update && t.update(); }'); ok('a redraw nothing called for: still in the field', (await busy()) === 'Map', await busy());
  await page.keyboard.type('s and more words', { delay: 20 }); ok('what you typed is kept while a file is read', (await busy()) === 'Maps and more words' && (await P('(p, s) => s.archive')) === 'Maps and more words', [await busy(), await P('(p, s) => s.archive')]);
  await sleep(1300); ok('typing a phrase saves once or twice, not on every key', writes >= 1 && writes <= 2, writes); ok('saved to disk', (await P('async p => (await p.loadData()).settings.archive')) === 'Maps and more words', await P('async p => (await p.loadData()).settings.archive'));
  // another device changed a setting: the open page shows it
  await P(`async p => { const load = p.loadData, d = await p.loadData(); d.settings.archive = 'From elsewhere'; p.loadData = async () => d; try { await p.onExternalSettingsChange(); } finally { p.loadData = load; } }`); await sleep(500);
  ok('a change from another device shows, on the same page', (await f.inputValue()) === 'From elsewhere' && (!pages || !(await names()).includes('Your notes')), [await f.inputValue(), await names()]);
  // a slow Sync read: the half-second save comes due, and settings close, before the file is in. What you typed and the other device's change both stay
  for (const how of ['the save comes due', 'settings close']) { await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); if (app.setting.openPagePath) app.setting.openPagePath('ideaverse-maps', ["What's on the map"]); }); await sleep(900);
    for (const q of main.context().pages()) if (await q.locator('.setting-item-name', { hasText: 'Archive folder' }).count().catch(() => 0)) page = q;
    const a = page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: /^Archive folder$/ }) }).last().locator('input'); await a.click(); await a.fill('Mine ' + how);
    await P(`(p, s, t) => { const load = p.loadData; p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.exclude = ['Theirs ${how}']; await new Promise(r => setTimeout(r, 1200)); return d; }; void p.onExternalSettingsChange(); }`);
    if (how === 'settings close') await main.evaluate(() => app.setting.close()); await sleep(2900); const d = await P('async p => { const s = (await p.loadData()).settings; return [s.archive, s.exclude]; }'); ok(`a slow Sync read, ${how}: both changes stay`, J(d) === J(['Mine ' + how, ['Theirs ' + how]]), d); }
  // closing settings right after typing saves it
  await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); if (app.setting.openPagePath) app.setting.openPagePath('ideaverse-maps', ["What's on the map"]); }); await sleep(900); for (const q of main.context().pages()) if (await q.locator('.setting-item-name', { hasText: 'Archive folder' }).count().catch(() => 0)) page = q;
  { const f = page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: /^Archive folder$/ }) }).last().locator('input');
    await f.click(); await f.fill('Last word'); await main.evaluate(() => app.setting.close()); await sleep(mob ? 900 : 150);   // a phone slides its settings shut first
  ok('closing settings saves what you just typed', (await P('async p => (await p.loadData()).settings.archive')) === 'Last word', await P('async p => (await p.loadData()).settings.archive')); }
  const mine = errs.filter(e => /ideaverse|duplicate|Settings:/i.test(e)); ok('no errors', !mine.length, mine);
  console.log(bad ? `${bad} FAILED` : 'all ok');
};
