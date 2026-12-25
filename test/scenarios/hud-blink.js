// Picking notes rebuilds the Recents and Links HUDs; every frame painted meanwhile must have them laid out: an outline, and with HUD shape Curved every row at its tilt
// ARC=1 for Curved, MODE=ship for the Starship, EDITM=1 for Edit mode on; any vault with a well-linked Home note
module.exports = async ({ page, sleep }) => {
  const ARC = !!process.env.ARC, SHIP = process.env.MODE === 'ship'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more === undefined ? '' : more); };
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.waitForFunction(() => { const h = app.vault.getMarkdownFiles().find(f => f.basename === 'Home'); return h && Object.keys(app.metadataCache.resolvedLinks[h.path] || {}).length > 6 && !app.metadataCache.inProgressTaskCount; }, null, { timeout: 60000 });
  await page.evaluate(([arc, edit]) => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); Object.assign(app.plugins.plugins['ideaverse-maps'].data.state, { 'iv-hudl': true, 'iv-recent': true, 'iv-recopen': true, 'iv-editm': edit, 'iv-recop': 100, 'iv-hudarc': arc }); }, [ARC, process.env.EDITM === '1']);
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3500); await page.locator('.ivm #q').fill('Home'); await sleep(600); await page.keyboard.press('Enter'); await page.waitForSelector('.ivm-lkhud .lkr', { timeout: 15000 }); await sleep(1500); await page.evaluate(() => document.activeElement && document.activeElement.blur());
  if (SHIP) { await page.evaluate(() => document.querySelector('.ivm #gocockpit').click()); await sleep(3000); }
  /* a message sent from a frame's callback arrives once that frame is painted, so what it finds is what was on screen */
  await page.evaluate(() => { const B = window.__blink = { n: 0, builds: 0, bad: [], moved: [], on: true }, ch = new MessageChannel(), last = {};
    ch.port1.onmessage = () => { for (const [k, s] of [['Recents', '.ivm-recents:not(.ivm-lkhud)'], ['Links', '.ivm-lkhud']]) { const P = document.querySelector('.ivm ' + s); if (!P || P.hidden || !P.offsetWidth) continue; const rows = [...P.querySelectorAll('.rcr')].filter(r => r.offsetHeight); if (!rows.length) continue; B.n++;
        const nu = last[k] !== rows[0]; if (last[k] && nu) B.builds++; last[k] = rows[0];
        const pr = P.getBoundingClientRect(), sig = Math.round(pr.top) + ',' + Math.round(pr.left) + ' ' + ((P.querySelector('svg.rcbg path') || { getAttribute: () => '' }).getAttribute('d')) + ' ' + rows.slice(0, 3).map(r => r.getAttribute('style')).join('|'); if (!nu && sig !== last[k + 's']) B.moved.push(k + ' ' + (last[k + 's'] || '').slice(0, 60) + ' → ' + sig.slice(0, 60)); last[k + 's'] = sig;
        const line = P.querySelector('svg.rcbg path'), flat = P.classList.contains('arc') ? rows.filter(r => !r.style.getPropertyValue('--rr')).length : 0; if (!line || flat || !P.querySelector('.rch').style.getPropertyValue('--rpl')) B.bad.push(`${k}: ${line ? '' : 'no outline '}${flat ? flat + ' flat rows' : ''}`); }
      if (B.on) requestAnimationFrame(() => ch.port2.postMessage(0)); };
    requestAnimationFrame(() => ch.port2.postMessage(0)); });
  const click = async (s, i) => { const p = await page.evaluate(([s, i]) => { const r = [...document.querySelectorAll('.ivm ' + s + ' .rcr')].filter(x => x.offsetHeight)[i]; if (!r) return null; const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, r.querySelector('.rcn').textContent]; }, [s, i]); if (!p) return; await page.mouse.click(p[0], p[1]); await sleep(900); };
  for (const [s, i] of [['.ivm-lkhud', 1], ['.ivm-recents:not(.ivm-lkhud)', 2], ['.ivm-lkhud', 0], ['.ivm-recents:not(.ivm-lkhud)', 5], ['.ivm-recents:not(.ivm-lkhud)', 0]]) await click(s, i);
  const B = await page.evaluate(() => { window.__blink.on = false; return window.__blink; });
  ok('the clicks rebuilt the lists', B.builds >= 4, `${B.builds} rebuilds in ${B.n} looks`); ok('every painted frame has them laid out', !B.bad.length, `${B.bad.length} bad: ${[...new Set(B.bad)].slice(0, 4).join('; ')}`); ok('and nothing shifts after it is first painted', !B.moved.length, `${B.moved.length}: ${B.moved.slice(0, 2).join('; ')}`); ok('no errors', !errs.length, errs.slice(0, 2).join(' | '));
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
