// Settings: every field that names something in the vault offers matches as you type, and says when what it holds isn't there. Makes its own notes, so any vault will do.
// MOB=1 runs it in phone emulation
module.exports = async ({ page: main, sleep }) => {
  let page = main, bad = 0; const J = JSON.stringify, shot = async n => { await page.screenshot({ path: `${process.env.SHOTS}/sugg-${process.env.MOB ? 'phone' : 'desk'}-${n}.png` }); };
  const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, p ? '' : J(more)); };
  await main.evaluate(async () => { const V = app.vault, mk = async (p, t) => { const d = p.split('/').slice(0, -1).join('/'); if (d && !V.getAbstractFileByPath(d)) await V.createFolder(d); if (!V.getAbstractFileByPath(p)) await V.create(p, t); };
    await mk('Zoo/Deep/Quokka.md', '---\ntags: [zq/alpha/doneish]\nzrating: 4\nzparent: "[[Zebra]]"\ncollections: ["[[Zcoll]]"]\n---\nx'); await mk('Zoo/Zebra.md', '---\nzword: hi\n---\nx'); await mk('Zoo/Twin.md', 'x'); await mk('Zoo/Deep/Twin.md', 'x');
    await mk('Zoo, comma/Note.md', 'x'); await mk('Zoo/Zpic.png', 'x'); await mk('Zoo/Zbase.base', 'formulas:\n  zf: \'"x"\'\nviews:\n  - type: table\n    name: T\n    order: [formula.zf]\n'); });
  await main.evaluate(async () => { for (let i = 0; i < 80 && !(app.metadataCache.getCache('Zoo/Deep/Quokka.md') || {}).frontmatter; i++) await new Promise(r => setTimeout(r, 250)); }); await sleep(1500);   // read by Obsidian first, so its tags are known
  const go = path => main.evaluate(path => { const s = app.setting; if (s.openPagePath) s.openPagePath('ideaverse-maps', path ? [path] : []); }, path).then(() => sleep(400));   // Obsidian 1.13+: the page a setting is on; before, they're all on one
  if (process.env.MOB) { await main.evaluate(() => app.emulateMobile(true)); await sleep(2500); await main.setViewportSize({ width: 412, height: 900 }); await sleep(500); }
  await main.evaluate(() => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); }); await sleep(1500);
  for (const q of main.context().pages()) if (await q.locator('.setting-item-name', { hasText: /^Rescan$/ }).count().catch(() => 0)) page = q;   // newer Obsidians open settings in their own window
  const I = '.suggestion-container .suggestion-item', S = k => main.evaluate(k => app.plugins.plugins['ideaverse-maps'].settings[k], k);
  const F = (name, i = 0) => page.locator('.setting-item').filter({ has: page.locator('.setting-item-name', { hasText: new RegExp('^' + name + '$') }) }).nth(i).locator('input[type=text], textarea').first();
  const now = () => page.evaluate(i => [...document.querySelectorAll(i)].map(e => e.textContent), I); let slow = 0;
  const items = async want => { const t0 = Date.now(); await sleep(350); let got = await now(); while (want && !got.includes(want) && Date.now() - t0 < 3000) { await sleep(100); got = await now(); } if (want && got.includes(want)) slow = Math.max(slow, Date.now() - t0); return got; };   // want: wait for it to show
  const warn = async l => { await sleep(150); return l.evaluate(e => { const w = e.closest('.setting-item').querySelector('.ivm-miss'); return w ? w.textContent : null; }); };
  const type = async (l, text) => { await page.evaluate(() => { const a = document.activeElement; if (a) a.blur(); }); await l.scrollIntoViewIfNeeded(); await l.click(); await l.fill(''); await sleep(100); await page.keyboard.type(text, { delay: 15 }); };
  const PAGES = {
    "What's on the map": ["Leave out", "Archive folder", "Hidden until picked", "Big maps only", "Date property"],
    "Idea Emergence levels": ["Home notes", "Map folders and tags", "Map collections"],
    "Property names": ["Up", "Related", "Collections", "Rank", "Properties to plot"],
    "Tags and emojis": ["Status tags", "Base", "Column"],
    "PKM Planet": ["Map image", "Creator's Continent image"] }, to = name => go((Object.entries(PAGES).find(([, l]) => l.includes(name)) || [''])[0]);
  // name, what to type, what must be offered, the setting, its value after Enter, something that isn't there
  const rows = [
    ['Leave out', 'zoodeep', 'Zoo/Deep', 'exclude', ['Zoo/Deep'], '#nosuchtag'], ['Leave out', '#zqal', '#zq/alpha', 'exclude', null, 'Nope/Folder'],
    ['Archive folder', 'zoodeep', 'Zoo/Deep', 'archive', 'Zoo/Deep', 'Nope'], ['Hidden until picked', 'zoo, c', 'Zoo, comma', 'packs', 'Zoo, comma', 'Nope'],
    ['Big maps only', 'zoodeep', 'Zoo/Deep', 'privateFolders', ['Zoo/Deep'], 'Nope'], ['Date property', 'zrat', 'zrating', 'dateProps', ['zrating'], 'nosuchprop'], ['Status tags', 'donei', 'doneish', 'statusTags', ['doneish'], 'nosuchend'],
    ['Base', 'zbas', 'Zoo/Zbase.base', 'emojiBase', 'Zoo/Zbase.base', null], ['Column', 'zf', 'formula.zf', 'emojiCol', 'formula.zf', 'formula.nope'],
    ['Up', 'zpar', 'zparent', 'upProps', ['zparent'], 'nosuchprop'], ['Related', 'zpar', 'zparent', 'relatedProps', ['zparent'], 'nosuchprop'], ['Collections', 'zpar', 'zparent', 'collectionProps', ['zparent'], 'nosuchprop'],
    ['Rank', 'zrat', 'zrating', 'rankProps', ['zrating'], 'nosuchprop'], ['Properties to plot', 'zrat', 'zrating', 'axisProps', ['zrating'], 'nosuchprop'],
    ['Map image', 'zpic', 'Zoo/Zpic.png', 'planetImage', 'Zoo/Zpic.png', 'Nope.png'], ["Creator's Continent image", 'zpic', 'Zoo/Zpic.png', 'creatorImage', 'Zoo/Zpic.png', 'Nope.png'],
    ['Way home note', 'quokk', 'Quokka', 'wayHome', 'Quokka', 'Nope Note'], ['Saved views folder', 'zoodeep', 'Zoo/Deep', 'viewsFolder', 'Zoo/Deep', 'Nope'], ['Home notes', 'quokk', 'Quokka', 'homeNotes', ['Quokka'], 'Nope Note'],
    ['Map folders and tags', '#zqal', '#zq/alpha', 'mapFolders', null, 'Nope'] ];
  const left = (name, l) => name === 'Saved views folder' ? l.blur() : null;   // that one is saved once you leave it
  for (const [name, typed, want, key, val, gone] of rows) { await to(name); const l = F(name); if (name === 'Column') await F('Base').fill('Zoo/Zbase.base'); await type(l, typed); const got = await items(want); if (name === 'Archive folder') await shot('one'); if (name === 'Home notes') await shot('list');
    ok(`${name}: "${typed}" offers ${want}`, got.includes(want), got.slice(0, 6)); if (!got.includes(want)) continue;
    await page.evaluate(([i, w]) => { const e = [...document.querySelectorAll(i)].find(x => x.textContent === w); if (e) e.click(); }, [I, want]); await sleep(200);
    ok(`${name}: picked`, val == null ? J(await S(key)) === J([want]) : J(await S(key)) === J(val), await S(key)); const w = await warn(l); ok(`${name}: no warning once picked`, w === '' || (name === 'Folder colors' && /Not a folder and a color/.test(w)), w);
    if (gone) { await l.fill(gone); await left(name, l); ok(`${name}: warns about ${gone}`, (await warn(l) || '').includes(gone), await warn(l)); if (name === 'Archive folder') await shot('warn'); }
    await l.fill(''); await left(name, l); ok(`${name}: empty, no warning`, (await warn(l)) === '', await warn(l)); }
  // lists: only the line the cursor is in is filled in; a new line offers nothing, so Enter there stays a new line; what's already listed isn't offered again
  await to('Leave out'); const lo = F('Leave out'); await type(lo, 'Zoo/Deep'); await page.keyboard.press('Enter'); ok('a finished line: Enter makes a new line', (await lo.inputValue()) === 'Zoo/Deep\n', await lo.inputValue());
  ok('an empty new line offers nothing', !(await items()).length, await items()); await page.keyboard.press('Enter'); await page.keyboard.type('zoode', { delay: 15 }); ok('a listed folder is not offered again', !(await items()).includes('Zoo/Deep'), await items());
  await lo.fill('zoocom\nZoo/Deep'); await lo.evaluate(e => e.setSelectionRange(3, 3)); await lo.press('End'); await page.keyboard.type('m'); ok('a folder with a comma is not offered in a list', !(await items()).some(x => x.includes(',')), await items());
  await lo.fill('zo\nZoo/Deep'); await lo.press('Control+Home'); await page.keyboard.press('End'); await page.keyboard.type('o'); await items('Zoo'); await page.keyboard.press('Enter'); await sleep(200); ok('a pick fills its own line only', (await lo.inputValue()) === 'Zoo\nZoo/Deep', await lo.inputValue());
  await to('Up'); const up = F('Up'); await type(up, 'up, zpar, related'); for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowLeft'); await page.keyboard.type('e'); await items('zparent'); await page.keyboard.press('Enter'); await sleep(200); ok('a pick fills its own name between commas', (await up.inputValue()) === 'up, zparent, related', await up.inputValue());
  // clicking into a list: the list that opens is for the line clicked, not where the cursor was
  await to('Leave out'); await lo.fill('Zoo\n#zqalp'); await lo.press('Control+Home'); await lo.blur(); await sleep(500); await lo.evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(300); {   // centered: a phone's settings header covers the top
    const b = await lo.boundingBox(), y = await lo.evaluate(e => { const c = getComputedStyle(e); return parseFloat(c.paddingTop) + 1.5 * (parseFloat(c.lineHeight) || 1.2 * parseFloat(c.fontSize)); }); const hit = await lo.evaluate((e, [x, y]) => e.ownerDocument.elementFromPoint(x, y) === e, [b.x + 60, b.y + y]); if (!hit) console.log('the click misses the field'); await page.mouse.click(b.x + 60, b.y + y); } { const got = await items('#zq/alpha'); ok('a click offers for the line clicked', got.includes('#zq/alpha'), got); }
  // leaving a field just as its list is due: no list may stay behind (Column reads its base first, so its list always comes a moment later)
  await to('Base'); await F('Base').fill('Zoo/Zbase.base'); for (const n of ['Column', 'Leave out', 'Up']) { await to(n); await F(n).fill('z'); await F(n).fill(''); await F(n).evaluate(e => { e.blur(); e.focus(); e.blur(); }); await sleep(900); ok(`${n}: no list left behind`, !(await now()).length, await now()); }
  // a whole name, typed out: Enter keeps it
  await to('Archive folder'); const ar = F('Archive folder'); await type(ar, 'Zoo/Deep'); { const got = await items('Zoo/Deep'); ok('a whole name comes first', got[0] === 'Zoo/Deep', got.slice(0, 3)); } await page.keyboard.press('Enter'); await sleep(200); ok('Enter keeps a whole name', (await S('archive')) === 'Zoo/Deep', await S('archive'));
  await to('Way home note'); const dn = F('Way home note'); await type(dn, 'twin'); { const got = await items('Zoo/Twin'); ok('notes that share a name are offered by path', got.includes('Zoo/Twin') && got.includes('Zoo/Deep/Twin'), got.slice(0, 5)); }
  for (const [v, w] of [['zebra', ''], ['Zoo/Zebra.md', '']]) { await dn.fill(v); ok(`Way home note takes ${v}`, (await warn(dn)) === w, await warn(dn)); }
  // a property first used while settings are open is offered too
  await main.evaluate(async () => { const f = app.vault.getAbstractFileByPath('Zoo/Twin.md'); await app.vault.modify(f, '---\nzlate: 1\n---\nx'); }); await sleep(2500); await to('Up'); await type(up, 'zlat'); ok('a new property is offered', (await items('zlate')).includes('zlate'), await items()); await main.evaluate(async () => { await app.vault.modify(app.vault.getAbstractFileByPath('Zoo/Twin.md'), 'x'); });
  await to('Saved views folder'); const vf = F('Saved views folder'); await vf.fill('/'); await vf.blur(); ok('views folder: / is fine', (await warn(vf)) === '' && (await S('viewsFolder')) === '/', await warn(vf));
  const mc = F('Map collections'); await to('Collections'); await F('Collections').fill('collections'); await to('Map collections'); await type(mc, 'zco'); { const got = await items('Zcoll'); ok('Map collections offers collections in use', got.includes('Zcoll'), got); } await mc.fill('Maps, Nope'); ok('Map collections: only the missing one that is not a default', (await warn(mc)) === 'Not found in this vault: Nope', await warn(mc));
  await sleep(700); const sel = await main.evaluate(async () => { const d = await app.plugins.plugins['ideaverse-maps'].loadData(); return d.settings.archive; }); ok('saved to disk', sel === 'Zoo/Deep', sel);
  console.log(`slowest list: ${slow} ms`); console.log(bad ? `${bad} FAILED` : 'all ok');
};
