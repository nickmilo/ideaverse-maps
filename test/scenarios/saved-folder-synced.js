// The saved views folder, or the file in it, changes under an open map. Each folder has its own views: setting another one opens those, and this map's stay with the old one;
// what another device writes to the open file is merged with what's saved here.
// Makes its own folders, so any vault will do. PART=1, 2, 3 or 4 runs that part (3 and 4 need T=110 or so)
module.exports = async ({ page, sleep }) => {
  await page.evaluate(() => app.setting.close()); await sleep(500);   // a leftover settings window would take the folder picker
  const trust = page.locator('.modal-container button', { hasText: /^Trust author/ }).first(); if (await trust.count()) { await trust.click(); await sleep(1500); await page.evaluate(() => app.setting.close()); await sleep(500); }   // Obsidian's question about a new vault, still open: it would take the focus back from a name being typed
  const out = await page.evaluate(async part => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), p = app.plugins.plugins['ideaverse-maps'], name = 'Maps of the Ideaverse - saved views.json', load = p.loadData, V = app.vault, proc = V.process, out = [];
    const text = views => JSON.stringify({ groups: [], tours: [], views: views.map(n => ({ name: n, view: 'emergence', mode: 'time' })) });
    const put = async (dir, t) => { if (!V.getAbstractFileByPath(dir)) await V.createFolder(dir); if (t != null) await V.create(`${dir}/${name}`, t); };
    const raw = dir => V.adapter.read(`${dir}/${name}`), read = async dir => { try { return JSON.parse(await raw(dir)).views.map(v => v.name).sort().join(); } catch (e) { return String(e.message); } };
    const pick = async dir => { p.saved.begin(); p.settings.viewsFolder = dir; const done = p.saved.choose(); await p.saveSettings(); await done; };   // as on a map or in Settings
    const save = n => { const q = s => document.querySelector('.ivm ' + s); q('#vname').value = n; q('#vsave').click(); };
    const synced = dir => { p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.viewsFolder = dir; return d; }; return p.onExternalSettingsChange(); };
    const vread = V.read; let writes = []; V.process = function (f, fn, ...a) { return proc.call(this, f, t => { const n = fn(t); if (n !== t) writes.push([f.parent.path, JSON.parse(n).views.map(v => v.name)]); return n; }, ...a); };
    const start = async (k, there = text(['Theirs'])) => { for (const l of app.workspace.getLeavesOfType('ideaverse-maps')) l.detach(); p.data.state['iv-views'] = []; await put('Old' + k, text(['Ours'])); await put('New' + k, there); await pick('Old' + k); await p.openMap(); await wait(2500); writes = []; };
    const check = async (what, k, want = 'Just saved,Theirs', wantOld = 'Ours') => { const got = await read('New' + k), old = await read('Old' + k), bad = writes.filter(([d, v]) => d === 'New' + k && !v.includes('Theirs')); out.push([what, got === want && old === wantOld && !bad.length, [got, old, bad]]); };
    try {
     if (!part || part === 1) {
      await start(1); save('Just saved'); void synced('New1'); await wait(3000); await check('a save waiting when Sync moves the folder', 1, 'Theirs', 'Just saved,Ours');
      // a map in a base is still reloading: this one is gone meanwhile, so nothing can save the old folder's views into the new one
      await start(2); const slow = { map: {}, unmount() {}, reload: () => wait(1500), showStale() {} }; (p.basesViews ||= new Set()).add ? p.basesViews.add(slow) : p.basesViews.push(slow); void synced('New2'); await wait(300); const down = !document.querySelector('.ivm #vsave'); await wait(4000); save('Just saved'); await wait(1200);
      if (p.basesViews.delete) p.basesViews.delete(slow); else p.basesViews.splice(p.basesViews.indexOf(slow), 1); out.push(['the old map is taken down before a slow one reloads', down, down]); await check('a save once the map is back', 2);
      // the folder typed in Settings: the open map isn't reloaded
      await start(3); await pick('New3'); save('Just saved'); await wait(1200); await check('the folder changed in Settings', 3);
      const shown = () => [...document.querySelectorAll('.ivm #vlist .vgo b')].map(b => b.textContent).sort().join(), there = shown(), told = [...document.querySelectorAll('.notice')].map(x => x.textContent).join(' | '); await pick('Old3'); await wait(300);
      out.push(['the list shows the new folder\'s views, a notice says where yours are, and going back shows them', there === 'Just saved,Theirs' && /New3\. [^|]*Old3/.test(told) && shown() === 'Ours', [there, told, shown()]]);
      // the file there is still coming in: left alone, then merged once it's whole
      await start(4, '{"views": [{"na'); await pick('New4'); save('Just saved'); await wait(1200); const half = await raw('New4');
      out.push(['a half-synced file there is left alone', half === '{"views": [{"na', half]);
      save('And another'); await wait(1200); const still = await raw('New4'); out.push(['and by the next save too', still === half, still]);
      await V.adapter.write(`New4/${name}`, text(['Theirs'])); await wait(2500); await check('once it is whole it opens, and what you saved meanwhile is with the old one', 4, 'Theirs', 'And another,Just saved,Ours');
     }
     if (!part || part === 2) {
      // a file already read comes in again in two parts, with a save in between
      await start(7); await pick('New7'); save('One'); await wait(1200); await V.adapter.write(`New7/${name}`, '{"views": [{"na'); await wait(1200); save('Just saved'); await wait(1000);
      await V.adapter.write(`New7/${name}`, text(['Ours', 'One', 'Theirs', 'Theirs too'])); await wait(2500); await check('a save between two parts of a synced file', 7, 'Just saved,One,Ours,Theirs,Theirs too');
      // the old folder's file changed, and it's still being read when the folder changes
      await start(6); V.read = async function (f) { const t = await vread.call(this, f); if (f.path.startsWith('Old6')) await wait(1000); return t; };
      await V.adapter.write(`Old6/${name}`, text(['Ours', 'More'])); await wait(400); await pick('New6'); await wait(1200); V.read = vread; save('Just saved'); await wait(1200);
      const six = await read('New6'); out.push(["a late read of the old folder's file", six === 'Just saved,Theirs' && await read('Old6') === 'More,Ours', [six, await read('Old6')]]);
      // another device's file shows up while the first save here waits
      await start(8, null); await pick('New8'); save('One'); await wait(150); await V.adapter.write(`New8/${name}`, text(['Theirs'])); await wait(2500); await check('a file that shows up while the first save waits', 8, 'One,Ours,Theirs');
      // half of a synced file is on disk and still being read when a waiting save comes due; what was deleted there stays deleted
      await start(9); await pick('New9'); save('One'); await wait(1200); const { id } = JSON.parse(await raw('New9')); V.read = async function (f) { const t = await vread.call(this, f); await wait(900); return t; };
      await V.adapter.write(`New9/${name}`, '{"views": [{"na'); save('Just saved'); await wait(700); const nine = await raw('New9'); out.push(['a save due while half a file is being read', nine === '{"views": [{"na', nine]);
      await V.adapter.write(`New9/${name}`, JSON.stringify({ ...JSON.parse(text(['One', 'Theirs'])), id, changed: {}, deleted: { views: { Ours: Date.now() } } })); await wait(3500); V.read = vread; await check('and once it is whole, merged', 9, 'Just saved,One,Theirs');
      // folder emojis stay with their views
      await start(10, JSON.stringify({ groups: [], tours: [], views: [], emojis: { Zettelkasten: '🗃️' } })); await V.adapter.write(`Old10/${name}`, JSON.stringify({ ...JSON.parse(await raw('Old10')), emojis: { Parts: '🔧' } })); await wait(1200); await pick('New10'); save('One'); await wait(1200);
      const ten = [await raw('New10'), await raw('Old10')].map(t => JSON.stringify(JSON.parse(t).emojis)); out.push(['folder emojis stay with their views', ten.join() === '{"Zettelkasten":"🗃️"},{"Parts":"🔧"}', ten]);
      // no file there yet
      await start(5, null); await pick('New5'); save('Just saved'); await wait(1200); const e = await read('New5'); out.push(['a folder with no views file gets one', e === 'Just saved,Ours', e]);
     }
     if (!part || part === 3) {
      const leaf = () => app.workspace.getLeavesOfType('ideaverse-maps')[0], q = s => document.querySelector('.ivm ' + s), json = async k => JSON.parse(await raw('New' + k)), to = k => pick('New' + k), mine = k => { delete p.data.state['iv-savedat']; delete p.data.state['iv-savedold']; p.settings.viewsFolder = 'New' + k; reread(); return p.saveSettings(); };   // mine: this device's data is from before changes were stamped, and that folder's
      const reread = () => { p.saved.was = JSON.parse(JSON.stringify(p.saved.copy())); }, all = async (k, o) => { let old = {}; try { old = await json(k); } catch { /* half a file */ } return V.adapter.write(`New${k}/${name}`, JSON.stringify({ groups: [], tours: [], views: [], emojis: {}, id: old.id, changed: old.changed, deleted: old.deleted, ...o })); }, one = n => ({ name: n, view: 'emergence', mode: 'time' });
      const emoji = async () => { q('.emolink').click(); await wait(50); q('.emob').click(); await wait(50); q('.emog').click(); };
      // the map closes right after a save, and another device's change came in just before it
      await start(11); await to(11); save('One'); await wait(1200); save('Just saved'); await all(11, { views: ['Ours', 'One', 'Theirs', 'Theirs too'].map(one) }); leaf().detach(); await wait(1500);
      await check('a map closed right after a save, the file changed elsewhere', 11, 'Just saved,One,Ours,Theirs,Theirs too'); await p.openMap(); await wait(2500);
      const back = p.data.state['iv-views'].map(v => v.name).sort().join(); out.push(['and it is all there on reopening', back === 'Just saved,One,Ours,Theirs,Theirs too', back]);
      // …or its first save is to a new folder
      await start(12, null); await to(12); save('Just saved'); leaf().detach(); await wait(1500); const e = await read('New12'); out.push(['a map closed right after its first save to a new folder', e === 'Just saved,Ours', e]);
      // a group moved here, a view added there
      await start(13); await to(13); await wait(300); await all(13, { groups: [{ name: 'G1' }, { name: 'G2' }], views: ['Theirs'].map(one) }); await wait(1500); const up = [...document.querySelectorAll('.ivm #vlist summary .vup')][1];
      up.click(); await all(13, { groups: [{ name: 'G1' }, { name: 'G2' }], views: ['Theirs', 'Theirs too'].map(one) }); await wait(2000); const o13 = await json(13), g13 = o13.groups.map(g => g.name).join() + ' ' + o13.views.map(v => v.name).sort().join();
      out.push(['a group moved here while a view is added there', /^G2,G1 .*Theirs,Theirs too$/.test(g13), g13]);
      // an emoji picked while the file is still coming in, as the map opens: kept, and one removed elsewhere stays removed
      for (const [k, what, again] of [[14, 'an emoji picked while the file is still coming in', false], [15, 'and with the map closed before it is whole', true]]) {
        for (const l of app.workspace.getLeavesOfType('ideaverse-maps')) l.detach(); p.data.state['iv-emofold'] = { Gone: '🌙' }; await put('New' + k, '{"views": [{"na'); await mine(k); await p.openMap(); await wait(2500); await emoji(); await wait(600);
        const had = Object.keys(p.data.state['iv-emofold']).filter(f => f !== 'Gone'); if (again) { leaf().detach(); await wait(300); } await all(k, { emojis: { Parts: '🔧' } }); if (again) await wait(800), await p.openMap(); await wait(3000);
        const inFile = (await json(k)).emojis, here = p.data.state['iv-emofold'], good = o => had.length === 1 && o[had[0]] && o.Parts === '🔧' && !o.Gone; out.push([what, good(inFile) && good(here), [had, inFile, here]]); }
      // a group only this map has
      for (const l of app.workspace.getLeavesOfType('ideaverse-maps')) l.detach(); await wait(300); p.data.state['iv-emofold'] = {}; p.data.state['iv-views'] = []; p.data.state['iv-vgroups'] = [{ name: 'Mine', open: false }]; await put('New16', text(['Theirs'])); await mine(16); await p.openMap(); await wait(3500);
      const g16 = JSON.stringify((await json(16)).groups); out.push(['a collapsed group only this map has', g16 === '[{"name":"Mine","open":false}]', g16]);
      // another device deletes that group and a view while no map is open here
      leaf().detach(); await wait(300); const o16 = await json(16); o16.groups = []; o16.views = []; o16.deleted.groups.Mine = o16.deleted.views.Theirs = Date.now(); await V.adapter.write(`New16/${name}`, JSON.stringify(o16)); await wait(500); await p.openMap(); await wait(3500);
      const o17 = await json(16), gone = [o17.groups, o17.views, p.data.state['iv-vgroups'], p.data.state['iv-views']]; out.push(['a group and a view deleted elsewhere stay deleted on reopening', !gone.flat().length, gone]);
      // two maps open: what's saved in one shows in the other
      const two = app.workspace.getLeaf('tab'); await two.setViewState({ type: 'ideaverse-maps', active: true }); await wait(2500); const [A, B] = app.workspace.getLeavesOfType('ideaverse-maps').map(l => l.view.containerEl); A.querySelector('#vname').value = 'From one'; A.querySelector('#vsave').click(); await wait(300);
      const seen = B.querySelector('#vlist').textContent.includes('From one'); two.detach(); out.push(['a view saved in one open map shows in another', seen, seen]);
     }
     if (!part || part === 4) {
      // the views change while you're in the middle of something
      const q = s => document.querySelector('.ivm ' + s), qa = s => [...document.querySelectorAll('.ivm ' + s)], json = async k => JSON.parse(await raw('New' + k)), one = (n, group, mode = 'time') => ({ name: n, view: 'emergence', mode, ...(group ? { group } : {}) });
      const open = async (k, o) => { await start(k, JSON.stringify({ groups: [], tours: [], views: [], emojis: {}, ...o })); for (const l of app.workspace.getLeavesOfType('ideaverse-maps')) l.detach(); for (const x of ['iv-views', 'iv-vgroups', 'iv-savedat', 'iv-savedold', 'iv-emofold']) delete p.data.state[x]; p.settings.viewsFolder = 'New' + k; p.saved.was = JSON.parse(JSON.stringify(p.saved.copy())); await p.saveSettings(); await p.openMap(); await wait(2500); q('#viewbtn').click(); await wait(200); };
      const elsewhere = async (k, fn) => { const o = await json(k); fn(o, Date.now()); await V.adapter.write(`New${k}/${name}`, JSON.stringify(o)); await wait(1200); }, row = n => qa('#vlist .vr').find(r => r.querySelector('b') && r.querySelector('b').textContent === n), drag = (el, type, y = 0) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer(), clientY: y }));
      const list = o => o.views.map(v => (v.group ? v.group + '/' : '') + v.name + (v.mode === 'time' ? '' : ':' + v.mode)).join(), abc = { views: ['A', 'B', 'C'].map(n => one(n)) };
      // a drag, while another device changes the dragged view, or deletes it
      await open(20, abc); const from = row('A'); drag(from, 'dragstart'); await elsewhere(20, (o, t) => { o.views[0].mode = 'ace'; o.changed.views.A = t; }); let to_ = row('B'), b = to_.getBoundingClientRect(); drag(to_, 'dragover', b.bottom - 1); drag(to_, 'drop', b.bottom - 1); drag(from, 'dragend'); await wait(1200);
      let o = await json(20); out.push(['a view changed elsewhere while you drag it', list(o) === 'B,A:ace,C' && !Object.keys(o.deleted.views).length, [list(o), o.deleted]]);
      await open(21, abc); const f2 = row('A'); drag(f2, 'dragstart'); await elsewhere(21, (o, t) => { o.views.shift(); delete o.changed.views.A; o.deleted.views.A = t; }); to_ = row('B'); b = to_.getBoundingClientRect(); drag(to_, 'dragover', b.bottom - 1); drag(to_, 'drop', b.bottom - 1); drag(f2, 'dragend'); await wait(1200);
      o = await json(21); out.push(['and one deleted elsewhere', list(o) === 'B,C' && Object.keys(o.deleted.views).join() === 'A' && !row('A'), [list(o), o.deleted]]);
      // a drag let go somewhere else: the list catches up
      await open(22, abc); const f3 = row('A'); drag(f3, 'dragstart'); await elsewhere(22, (o, t) => { o.views.push(one('D')); o.changed.views.D = t; }); const mid = !!row('D'); drag(f3, 'dragend'); await wait(100); out.push(['the list catches up after a drag', !mid && !!row('D'), [mid, !!row('D')]]);
      // a group renamed while its file comes in: what you typed stays, and its views stay in it; Enter or a click elsewhere
      for (const [k, how] of [[23, 'Enter'], [24, 'blur']]) { await open(k, { groups: [{ name: 'G', open: true }], views: [one('A', 'G'), one('B')] }); q('#vlist summary .t').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); const inp = q('#vlist .vgren'); inp.focus(); inp.value = 'Renamed';
        await elsewhere(k, (o, t) => { o.groups[0].open = false; o.changed.groups.G = t; o.views[1].mode = 'ace'; o.changed.views.B = t; }); const kept = inp.isConnected && inp.value; if (how === 'Enter') inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else { inp.dispatchEvent(new FocusEvent('blur')); }
        await wait(1200); o = await json(k); const got = JSON.stringify(o.groups) + ' ' + list(o); out.push([`a group renamed while its file comes in (${how})`, kept === 'Renamed' && got === '[{"name":"Renamed","open":false}] Renamed/A,B:ace', [kept, got]]); }
      // …and while the plugin's data comes in with another device's saved views, and nothing else new
      await open(27, { groups: [{ name: 'G', open: true }], views: [one('A', 'G')] }); await wait(1200); q('#vlist summary .t').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); const i27 = q('#vlist .vgren'); i27.focus(); i27.value = 'Renamed';
      p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.state['iv-views'].push(one('B')); d.state['iv-savedat'].changed.views.B = Date.now(); return d; }; await p.onExternalSettingsChange(); await wait(600); const alive = i27.isConnected && i27.value; i27.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(1200); o = await json(27); out.push(['a group renamed while plugin data comes in', alive === 'Renamed' && list(o) === 'Renamed/A,B', [alive, list(o)]]);
      // a group with no open or shut in the file isn't a change made here
      await open(25, { groups: [{ name: 'G' }], views: [one('A', 'G')] }); o = await json(25); out.push(['showing the list changes nothing', JSON.stringify(o.groups) === '[{"name":"G"}]', o.groups]);
      // emojis copied from a base, while the map that asked closes and another map sets one
      await open(26, abc); const two = app.workspace.getLeaf('tab'); await two.setViewState({ type: 'ideaverse-maps', active: true }); await wait(2500); const [A, B] = app.workspace.getLeavesOfType('ideaverse-maps').map(l => l.view), host = A.containerEl.querySelector('.emoimp'), folder = p.app.vault.getMarkdownFiles().map(f => f.path).find(f => f.includes('/')), was = p.baseQ, eb = p.settings.emojiBase;
      let go; const gate = new Promise(r => { go = r; }); let asked = 0; p.settings.emojiBase = 'x.base'; p.baseQ = new Proxy({}, { get: (_, k) => k === 'then' ? undefined : async () => { asked++; await gate; return { map: { [folder]: '🌙' }, path: 'x.base' }; } }); host.click(); await wait(200);
      A.leaf.detach(); await wait(200); B.containerEl.querySelector('.emolink').click(); await wait(100); B.containerEl.querySelector('.emob').click(); await wait(100); B.containerEl.querySelector('.emog').click(); await wait(800); const set = JSON.stringify((await json(26)).emojis); go(); await wait(1500); p.baseQ = was; p.settings.emojiBase = eb;
      const end = JSON.stringify((await json(26)).emojis); out.push(['a map closed while it copies emojis leaves the ones set since', asked > 0 && set !== '{}' && end === set, [asked, set, end]]);
      // a saved view opened and then adjusted stays as it was saved
      const dv = app.workspace.getLeavesOfType('ideaverse-maps')[0].view.debug.__ivViews; await wait(300); const P = { ...dv.snap(), name: 'P', view: 'posters', pst: { across: null, lanes: null, size: null, height: null, rng: {}, lhide: {} } }; await elsewhere(26, (o, t) => { o.views.push(P); o.changed.views.P = t; });
      dv.apply(dv.list().find(v => v.name === 'P')); await wait(2500); const sl = q('#rng-across input'); let moved = false; if (sl) { sl.value = String((+sl.min + +sl.max) / 2); sl.dispatchEvent(new Event('input')); sl.dispatchEvent(new Event('change')); moved = Object.keys(dv.snap().pst.rng).length > 0; } await wait(300);
      const seen = JSON.stringify(dv.list().find(v => v.name === 'P').pst.rng); out.push(['a saved view opened and adjusted stays as saved', moved && seen === '{}', [!!sl, moved, seen]]);
     }
    } finally { V.process = proc; V.read = vread; p.loadData = load; }
    return out; }, +process.env.PART || 0);
  let bad = 0; for (const [what, pass, got] of out) { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : JSON.stringify(got)); } console.log(bad ? bad + ' FAILED' : 'all ok');
};
