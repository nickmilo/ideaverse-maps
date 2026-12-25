// A setting you change while Sync brings data.json in: it's never lost, the other device's changes aren't either, and a file that can't be read is
// never written over by it. Makes its own notes, so any vault will do
module.exports = async ({ page, sleep }) => {
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), p = app.plugins.plugins['ideaverse-maps'], t = p.settingTab, load = p.loadData, save = p.saveData, out = []; let writes = 0;
    const ok = (what, pass, got) => out.push([what, pass, got]), disk = async () => (await load.call(p)).settings.archive, type = v => { p.settings.archive = v; t.changed('archive'); };
    p.settings; await p.saveSettings(); await wait(300); p.saveData = function (d) { writes++; return save.call(this, d); };
    try {
      // an older read finishes after a newer one; you type and close settings in between
      let slow; p.loadData = () => { const d = load.call(p); return new Promise(r => { slow = async () => r(await d); }); };
      const a = p.onExternalSettingsChange(); await wait(20); p.loadData = load; await p.onExternalSettingsChange();
      type('between'); t.hide(); await wait(600); await slow(); await a; await wait(2600); ok('two overlapping reads: what you typed is saved', await disk() === 'between' && !p.unsavedSettings, await disk());
      // three tries, a second apart, all fail: typed at the start of them, or just before the last
      for (const [when, close] of [[20, true], [1800, true], [1800, false]]) { p.loadData = async () => { throw new Error('half-written'); };
        const b = p.onExternalSettingsChange(); await wait(when); writes = 0; type('typed at ' + when); await b; await wait(50); if (close) t.hide(); await wait(1500);
        ok(`an unreadable file, typed at ${when} ms, ${close ? 'settings closed' : 'left open'}: not written over`, writes === 0, writes); }
      // readable again: the next read merges what you typed with what the other device changed
      p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.exclude = ['Theirs']; return d; };
      await p.onExternalSettingsChange(); await wait(2600); const s = (await load.call(p)).settings; ok('readable again: both changes are saved', s.archive === 'typed at 1800' && JSON.stringify(s.exclude) === '["Theirs"]', [s.archive, s.exclude]);
      // the file reads as nothing, or as something else: not taken for an empty one, and read again before the next save
      for (const junk of [null, { settings: 'x', state: 'y' }, { junk: true }]) { p.store.set('iv-testkeep', 1); await wait(1000); p.loadData = async () => junk; writes = 0; await p.onExternalSettingsChange(); p.store.set('iv-testkeep', 2); await wait(300);
        const kept = p.data.state['iv-testkeep'] === 2 && p.settings.archive === 'typed at 1800' && writes === 0; p.loadData = load; await wait(1800); ok(`a file that reads as ${junk ? 'junk' : 'nothing'}: nothing here is lost`, kept && (await load.call(p)).state['iv-testkeep'] === 2, [kept, p.data.state['iv-testkeep'], writes]); }
      p.store.set('iv-testkeep', undefined); await wait(1000);
      // after the last failed try, while it's still looking whether the file is there: a change waits too
      { const ad = app.vault.adapter, ex = ad.exists; let answer; p.loadData = async () => { throw new Error('half-written'); }; ad.exists = function (f, ...a) { return f.endsWith('ideaverse-maps/data.json') ? new Promise((r, no) => { answer = no; }) : ex.call(this, f, ...a); };
        const c = p.onExternalSettingsChange(); for (let i = 0; i < 40 && !answer; i++) await wait(100); writes = 0; p.settings.archive = 'typed while looking'; await p.saveSettings('archive'); const held = writes === 0; ad.exists = ex; answer(new Error('no answer')); await c; p.loadData = load; await wait(2600);
        ok('a change made while the failed read is looked into: held, then saved', held && await disk() === 'typed while looking', [held, await disk()]); }
      // a map drawn again for a change from another device keeps the tour being recorded
      { await app.commands.executeCommandById('ideaverse-maps:open'); const leaf = () => app.workspace.getLeavesOfType('ideaverse-maps')[0]; for (let i = 0; i < 150 && !(leaf() && leaf().view.map); i++) await wait(100);
        const was = leaf().view.map; was.recording({ rec: { notes: ['one.md', 'two.md'], start: {} }, pending: null, name: '' }); p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.exclude = ['Theirs again']; return d; };
        await p.onExternalSettingsChange(); const now = leaf().view.map, k = now && now.recording(); ok('a map drawn again goes on recording its tour', now !== was && !!k && k.rec.notes.slice(0, 2).join() === 'one.md,two.md', k); if (now) now.recording({ rec: null, pending: null, name: '' });
        // nothing to map with one device's settings: drawn once another change brings notes back
        const change = async x => { p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.exclude = [x]; return d; }; await p.onExternalSettingsChange(); }, scan = p.getGraph;
        p.getGraph = async () => ({ nodes: [], links: [] }); await change('All of it'); const none = !leaf().view.map; p.getGraph = scan; await change('Theirs again'); ok('a map with nothing to show is drawn again when there is', none && !!leaf().view.map, [none, !!leaf().view.map]); }
      // an older read still trying when a newer one is done: it stops, and what's waiting is saved
      { let tries = 0; p.loadData = async () => { tries++; throw new Error('half-written'); }; const a = p.onExternalSettingsChange(); await wait(100); p.loadData = load; await p.onExternalSettingsChange(); const n = tries; p.loadData = async () => { tries++; return load.call(p); }; writes = 0; p.store.set('iv-testkeep', 3); await a; await wait(2200); p.loadData = load;
        ok('an older read stops once a newer one is done', tries === n && writes === 1, [n, tries, writes]); p.store.set('iv-testkeep', undefined); await wait(1000); }
    } finally { p.loadData = load; p.saveData = save; }
    return out; });
  // a toggle flipped while the file is being read: only that setting is held
  const click = async (path, name, what) => { await page.evaluate(path => { app.setting.open(); app.setting.openTabById('ideaverse-maps'); if (app.setting.openPagePath) app.setting.openPagePath('ideaverse-maps', path); }, path); await sleep(900); let at = null;
    for (const q of page.context().pages()) { const l = q.locator('.setting-item').filter({ has: q.locator('.setting-item-name', { hasText: new RegExp('^' + name + '$') }) }).last(); if (await l.count().catch(() => 0)) at = l; }
    await page.evaluate(() => { const p = app.plugins.plugins['ideaverse-maps'], load = p.loadData; p.loadData = async () => { p.loadData = load; const d = await load.call(p); d.settings.exclude = ['Theirs ' + Date.now()]; window.theirs = d.settings.exclude[0]; await new Promise(r => setTimeout(r, 1200)); return d; }; void p.onExternalSettingsChange(); });
    await what(at); await sleep(2900); return page.evaluate(async () => { const p = app.plugins.plugins['ideaverse-maps'], d = (await p.loadData()).settings; return { ...d, both: d.exclude[0] === window.theirs && p.settings.exclude[0] === window.theirs }; }); };
  { const was = await page.evaluate(() => !!app.plugins.plugins['ideaverse-maps'].settings.mdLinks), s = await click(["What's on the map"], 'Markdown links', l => l.locator('.checkbox-container').click());
    r.push(['a toggle during a Sync read: it and the other device\'s change are saved', s.mdLinks === !was && s.both, [was, s.mdLinks, s.exclude]]); }
  // turned off with a change still waiting: it's saved, and a read that ends later saves nothing
  r.push(...await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), id = 'ideaverse-maps', p = app.plugins.plugins[id], load = p.loadData, save = p.saveData; let writes = 0, reads = 0; p.saveData = function (d) { writes++; return save.call(this, d); };
    p.loadData = async () => { throw new Error('half-written'); }; const older = p.onExternalSettingsChange(); await wait(100); p.loadData = load; await p.onExternalSettingsChange(); p.store.set('iv-testlast', 7); await app.plugins.disablePlugin(id); await older; await wait(1200); const last = (await load.call(p)).state['iv-testlast'], w = writes; p.loadData = async () => { reads++; return load.call(p); }; p.store.set('iv-testlast', 8); await p.saveSettings(); await p.onExternalSettingsChange(); await wait(1200);
    const out = [['turned off with a change waiting, and an older read still trying: saved once, and nothing after', last === 7 && w === 1 && writes === 1 && reads === 0, [last, w, writes, reads]]]; await app.plugins.enablePlugin(id); await wait(500); app.plugins.plugins[id].store.set('iv-testlast', undefined); await wait(1000); return out; }));
  let bad = 0; for (const [what, pass, got] of r) { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', what, pass ? '' : JSON.stringify(got)); }
  console.log(bad ? bad + ' FAILED' : 'all ok');
};
