// Settings → Saved views and tours → Folder, with a map open: the folder changes once you leave the field, press Enter or close Settings, not while you type; a folder with a views file opens it,
// another starts as a copy (its file waits for a save), and yours stay with the old one. Makes its own folders, so any vault will do
module.exports = async ({ page: main, sleep }) => {
  let page = main, bad = 0; const name = 'Maps of the Ideaverse - saved views.json', views = d => main.evaluate(async p => JSON.parse(await app.vault.adapter.read(p)).views.map(v => v.name).join(), `${d}/${name}`), count = () => main.evaluate(() => app.vault.getAllLoadedFiles().filter(x => x.children).length);
  const shown = () => main.evaluate(() => [...document.querySelectorAll('.ivm #vlist .vgo b')].map(b => b.textContent).join()), set = () => main.evaluate(() => app.plugins.plugins['ideaverse-maps'].settings.viewsFolder);
  const ok = (what, got, want) => { const pass = JSON.stringify(got) === JSON.stringify(want); if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : JSON.stringify(got)); };
  await main.evaluate(async name => { app.setting.close(); const V = app.vault, p = app.plugins.plugins['ideaverse-maps'], f = n => JSON.stringify({ groups: [], tours: [], views: [{ name: n, view: 'emergence', mode: 'time' }] });
    for (const [d, n] of [['OldF', 'Ours'], ['NewF', 'Theirs'], ['NewG', 'Others']]) { await V.createFolder(d); await V.create(`${d}/${name}`, f(n)); } p.settings.viewsFolder = 'OldF'; await p.saveSettings(); await p.openMap(); }, name); await sleep(3000);
  const n0 = await count(), open = async () => { page = main; await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); }); await sleep(1500); for (const q of main.context().pages()) if (await q.locator('.setting-item-name', { hasText: /^Rescan$/ }).count().catch(() => 0)) page = q; };   // newer Obsidians open settings in their own window
  await open(); const box = () => page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: /^Folder$/ }) }).locator('input[type=text]').first(), type = async t => { const b = box(); await b.scrollIntoViewIfNeeded(); await b.click(); await b.fill(''); await page.keyboard.type(t, { delay: 80 }); await sleep(900); };
  ok('the map has the folder in Settings', [await shown(), await set()], ['Ours', 'OldF']);
  await type('NewF'); ok('typing, even a pause on a folder with views, changes nothing', [await shown(), await set()], ['Ours', 'OldF']);
  await page.keyboard.type('/2026', { delay: 80 }); await page.keyboard.press('Escape').catch(() => {}); if (!await box().isVisible().catch(() => false)) await open(), await type('NewF/2026'); await box().blur(); await sleep(1200);
  ok('left: a folder with no views file starts as a copy, and nothing is made yet', [await shown(), await set(), await count() - n0], ['Ours', 'NewF/2026', 0]);
  await type('NewF'); await page.keyboard.press('Enter'); await sleep(1200); ok('Enter: a folder with a views file opens it', [await shown(), await set()], ['Theirs', 'NewF']);
  await type('NewG'); await box().blur(); await sleep(1200); ok('left again', [await shown(), await set()], ['Others', 'NewG']);
  await type('OldF'); await main.evaluate(() => app.setting.close()); await sleep(1500); ok('Settings closed with the cursor still in the field', [await shown(), await set()], ['Ours', 'OldF']);
  ok('every file is as it was', [await count() - n0, await views('OldF'), await views('NewF'), await views('NewG')], [0, 'Ours', 'Theirs', 'Others']); console.log(bad ? bad + ' FAILED' : 'all ok');
};
