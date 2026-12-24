// Settings → Main folders, on a vault from make-para-vault.py: groups, live moves, ticks and saved views as folders are listed and unlisted
module.exports = async ({ page, sleep, shot }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); let bad = 0;
  const ok = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want), p = g === w; if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, p ? '' : `got ${g}, want ${w}`); };
  const ID = 'ideaverse-maps', Z = 'Zettelkasten', AR = '2 - Areas', H = AR + '/Health', WK = AR + '/Work', CL = WK + '/Clients', EN = 'Parts/Engine';
  const D = (js, arg) => page.evaluate(([js, arg]) => new Function('D', 'a', 'return ' + js)(app.workspace.getLeavesOfType('ideaverse-maps')[0].view.debug, arg), [js, arg]);
  const list = async main => { await page.evaluate(async ([ID, main]) => { const p = app.plugins.plugins[ID]; p.settings.mainFolders = main; await p.saveSettings(); app.workspace.getLeavesOfType(ID)[0].view.debug.__ivFold = null; await p.rescan(); }, [ID, main]);
    await page.waitForFunction(ID => { const v = app.workspace.getLeavesOfType(ID)[0].view; return v.debug && v.debug.__ivFold && v.debug.__ivFold.state().cols.length; }, ID, { timeout: 30000 }); await sleep(250); };
  const clear = () => page.evaluate(ID => { const s = app.plugins.plugins[ID].data.state; for (const k of ['iv-folders', 'iv-subsoff']) delete s[k]; }, ID);
  const pref = k => page.evaluate(([ID, k]) => app.plugins.plugins[ID].data.state[k] ?? null, [ID, k]);
  const state = () => D('D.__ivFold.state()'), shown = dir => D('D.__ivFold.shown(a)', dir), at = p => D('D.__ivFold.at(a)', p), tree = p => D('D.__ivFold.tree(a)', p);
  const snap = () => D('D.__ivViews.snap()'), apply = async v => { await D('(D.__ivViews.apply(a), 1)', v); await sleep(150); };
  const click = async sel => { const hit = await page.evaluate(sel => { const r = document.querySelector('.ivm'); if (r.querySelector('#foldpop').hidden) r.querySelector('#foldbtn').click(); const e = r.querySelector('#foldlist ' + sel); if (e) e.click(); return !!e; }, sel); if (!hit) { bad++; console.log('FAIL no such row', sel); } await sleep(150); };
  const open = f => click(`.fsub[data-f="${f}"]`), tick = f => click(`input[value="${f}"]`), tickSub = f => click(`input[data-sub="${f}"]`);
  const move = async (a, b) => { await page.evaluate(async ([a, b]) => { await app.fileManager.renameFile(app.vault.getAbstractFileByPath(a), b); }, [a, b]); await sleep(1500); };

  await page.evaluate(() => app.vault.setConfig('alwaysUpdateLinks', true));   // no prompt on a rename
  const PART = process.env.PART || '123';   // run the parts apart with PART=1, 2 or 3

  // nothing listed: as before, and opening a map (or a base) writes nothing about folders
  await page.evaluate(ID => { app.plugins.plugins[ID].settings.mainFolders = []; }, ID); await clear();
  if (PART.includes('1')) {
  const base0 = 'views:\n  - type: ideaverse-map\n    name: Map\n'; await page.evaluate(async b => { await app.vault.adapter.write('Maps Probe.base', b); }, base0); await sleep(800);
    await page.evaluate(async () => { await app.workspace.getLeaf('tab').openFile(app.vault.getAbstractFileByPath('Maps Probe.base')); });
  await page.waitForSelector('.ivm-bases .ivm canvas', { timeout: 60000 }); await sleep(3500);
  ok('opening a base writes no folder ticks to its file', /iv-fold/.test(await page.evaluate(() => app.vault.adapter.read('Maps Probe.base'))), false);
  await page.evaluate(() => { for (const l of app.workspace.getLeavesOfType('bases')) l.detach(); }); await page.evaluate(b => app.vault.adapter.write('Maps Probe.base', b), base0);
    // a base with ticks of its own, across a change of main folders (the main map's ticks and groups differ)
    const inBase = js => page.evaluate(js => new Function('r', 'return ' + js)([...document.querySelectorAll('.ivm-bases .ivm')].find(e => e.offsetParent)), js);
    const openBase = async main => { await page.evaluate(async ([ID, main]) => { const p = app.plugins.plugins[ID]; p.settings.mainFolders = main; await p.saveSettings(); p.graph = null; await app.workspace.getLeaf('tab').openFile(app.vault.getAbstractFileByPath('Maps Probe.base')); }, [ID, main]); await page.waitForSelector('.ivm-bases .ivm canvas', { timeout: 60000 }); await sleep(2500); await inBase("r.querySelector('#foldbtn').click()"); };
    const closeBase = async () => { await sleep(1800); await page.evaluate(() => { for (const l of app.workspace.getLeavesOfType('bases')) l.detach(); }); await sleep(300); };
    const ticks = () => inBase("[...r.querySelectorAll('#foldlist input:not([data-sub])')].filter(c => c.checked).map(c => c.value)");
    await openBase([]); await inBase(`r.querySelector('#foldlist input[value="${Z}"]').click()`); await closeBase();
    await page.evaluate(([ID, of]) => { app.plugins.plugins[ID].data.state['iv-folders'] = { on: ['Parts'], of }; }, [ID, [H, '0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts', Z]]);
    await openBase([H]); ok('a base keeps its own ticks when a folder is listed', await ticks(), [H, '0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts']); await closeBase();
    await page.evaluate(([ID, b]) => { app.plugins.plugins[ID].settings.mainFolders = []; app.plugins.plugins[ID].graph = null; return app.vault.adapter.write('Maps Probe.base', b); }, [ID, base0]); }
  await clear();
  await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); await page.waitForSelector('.ivm canvas', { timeout: 60000 }); await sleep(1500);
  await page.evaluate(() => { document.querySelector('.ivm #xseg button[data-x="ace"]').click(); }); await sleep(800);
  await list([]); const all = (await state()).groups;
  ok('nothing listed: the top folders, A to Z', all, ['0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts', Z]);
  ok('nothing listed: no folder prefs written', await pref('iv-folders'), null);
  const nH = await shown(H), nCL = await shown(CL), nEN = await shown(EN), nA = await shown(AR);

  if (PART.includes('2')) {
  // saved views from before anything is listed
  const vAll = await snap();
  await open(AR); await tickSub(H); const vNoH = await snap(); await tickSub(H);
  await tick(AR); const vNoA = await snap(); await tick(AR);
  await click(`.fonly[data-only="${H}"]`); const vOnlyH = await snap(); await clear();

  // listed: order, trees, columns
  await list([Z, H]);
  ok('listed folders come first', (await state()).groups, [Z, H, '0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts']);
  ok('a column each, in that order', (await state()).cols, [Z, H, '0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts']);
  ok('Health has left the Areas tree', (await tree(AR)).kids, [AR + '/School', WK]);
  await apply(vAll); ok('old view, all on: Health shows', await shown(H), nH);
  await apply(vNoH); ok('old view, Health off: stays off', [await shown(H), await shown(AR)], [0, nA - nH]); ok('  and its box is unticked', (await state()).on.includes(H), false);
  await apply(vNoA); ok('old view, Areas off: Health off too', await shown(AR), 0);
  await apply(vOnlyH); ok('old view, only Health: just Health', [await shown(H), await shown(AR), await shown(Z)], [nH, nH, 0]);
  await apply(vAll); ok('Chord follows the same order', (await state()).arcs, ['(root)', Z, H, '0 - Inbox', '1 - Projects', AR, '3 - Resources', 'Parts']);
  await open(H); await click(`.fonly[data-only="${H}/Logs"]`); const nL = await shown(H + '/Logs'), vLogs = await snap();
  await list([]); ok('unlisted while only its Logs show: only they do', [await shown(H), await shown(AR), await shown(Z)], [nL, nL, 0]);
  await apply(vAll); await apply(vLogs); ok('a view saved while it was listed: the same', [await shown(H), await shown(AR), await shown(Z)], [nL, nL, 0]);
  await list([Z, H]); await apply(vAll);

  // moves while the map is open
  const pick = d => page.evaluate(d => app.vault.getMarkdownFiles().find(f => f.parent.path === d).path, d), nm = p => p.split('/').pop();
  { const a = await pick(AR + '/School'), b = H + '/' + nm(a), t0 = (await tree(H)).total, s0 = (await tree(AR)).total; await move(a, b); const r = await at(b);
    ok('moved in: group, column, landed', [r.ace, r.col, r.shows, r.there], [H, H, true, true]); ok('  counts follow', [(await tree(H)).total, (await tree(AR)).total], [t0 + 1, s0 - 1]);
    const c = H + '/Renamed here.md'; await move(b, c); ok('renamed inside', [(await at(c)).ace, (await at(c)).title], [H, 'Renamed here']);
    await move(c, a); const q = await at(a); ok('moved back out', [q.ace, q.sub, q.col, q.there], [AR, AR + '/School', AR, true]); ok('  counts back', [(await tree(H)).total, (await tree(AR)).total], [t0, s0]); }
  { const a = await pick(H + '/Logs'), b = 'Loose.md'; await move(a, b); ok('moved to the top level', [(await at(b)).ace, (await at(b)).shows], ['(root)', true]); await move(b, a); ok('  and back', (await at(a)).sub, H + '/Logs'); }
  await page.evaluate(async p => { if (!app.vault.getAbstractFileByPath(p)) await app.vault.createFolder(p); }, AR + '/New');
  await list([Z, H, AR + '/New']);
  { const a = await pick(AR + '/School'), b = AR + '/New/' + nm(a); await move(a, b); const r = await at(b); ok('moved into a listed folder that was empty: stays in Areas until a rescan', [r.ace, r.col, r.shows], [AR, AR, true]);
    await list([Z, H, AR + '/New']); ok('  then a group of its own', (await at(b)).ace, AR + '/New'); await move(b, a); }

  }

  if (PART.includes('3')) {
  // a parent with nothing left in it
  await clear(); await list([]); await tick('0 - Inbox'); await list([EN]);
  ok('emptied parent: gone, and Engine shows', [(await state()).groups.includes('Parts'), await shown(EN)], [false, nEN]);
  await tick(Z); await list([]); ok('unlisted again: Parts still shows, the unticked stay off', [await shown(EN), await shown('0 - Inbox'), await shown(Z)], [nEN, 0, 0]);
  await tick('Parts'); await list([EN]); ok('emptied parent, unticked: Engine stays off', await shown(EN), 0);

  // a folder deeper in than a subfolder that is switched off, or than a listed folder that is unticked
  await clear(); await list([]); await open(AR); await tickSub(WK); await list([CL]);
  ok('Work off, then Clients listed: stays off, unticked', [await shown(CL), (await state()).on.includes(CL)], [0, false]);
  await tick(CL); ok('ticked: Clients shows though Work is off', [await shown(CL), await shown(WK)], [nCL, nCL]);
  await list([CL]); ok('  and after a rescan', [await shown(CL), await shown(WK)], [nCL, nCL]);
  await list([]); ok('  and once unlisted', [await shown(CL), await shown(WK)], [nCL, nCL]);
  await clear(); await list([WK]); await tick(WK); await list([WK, CL]); ok('Work listed and unticked, then Clients listed: off', await shown(CL), 0);

  // untick, rescan, unlist
  await clear(); await list([H]); await tick(H); await list([H]); ok('unticked stays off after a rescan', await shown(H), 0);
  await list([]); ok('unlisted: still off, as a subfolder', [await shown(H), await shown(AR)], [0, nA - nH]);
  await open(AR); await tickSub(H); await list([]); ok('  switched back on, it stays on', await shown(H), nH);
  }
  await clear(); await list([]); ok('the vault is as it began', [(await state()).groups, await shown(AR)], [all, nA]);
  console.log(bad ? `${bad} FAILED` : 'all passed', '| page errors:', errs.join(' | ') || 'none');
};
