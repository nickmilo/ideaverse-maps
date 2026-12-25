// Edit mode's tucked tabs look like the tabs beside them: the primary note's like Legend's and Animations', the support note's like Recents' and Links'
// any vault with a well-linked Home note; TAG names the shots
module.exports = async ({ page, sleep, shot }) => {
  page.setDefaultTimeout(5000); const TAG = process.env.TAG || 'et'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(() => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-hudl'] = true; s['iv-editm'] = true; });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3000);
  for (let t = 0; t < 6; t++) { await page.locator('.ivm #q').fill(''); await page.locator('.ivm #q').fill('Home'); await sleep(700 + 500 * t); await page.keyboard.press('Enter'); try { await page.waitForFunction(() => { const c = document.querySelector('.ivm-card-left'); return c && !c.hidden; }, null, { timeout: 3000 }); break; } catch (e) { /* a busy machine: the search wasn't ready */ } }
  await sleep(1500);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const click = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (e && !e.hidden) e.click(); return !!e; }, s);
  await click('.hudtab'); await sleep(700); await page.locator('.ivm-lkhud .lkr').first().click({ modifiers: ['ControlOrMeta', 'Alt'] }); await sleep(2500);
  for (const s of ['.ivm-recents:not(.ivm-lkhud) .ivm-x', '.ivm-lkhud .ivm-x']) { await click(s); await sleep(500); }
  for (const k of ['right', 'left']) { const b = page.locator(`.ivm-card-${k} .cardcol:visible`); console.log(k, 'tuck buttons', await b.count()); if (await b.count()) await b.first().click(); await sleep(700); }
  if (await page.evaluate(() => document.querySelector('.ivm #anitab').hidden)) { await click('#animdock'); await sleep(500); }
  if (await page.evaluate(() => { const l = document.querySelector('.ivm #legend'); return l && !l.hidden; })) { await click('#legend'); await sleep(500); }
  const look = s => page.evaluate(s => { const e = document.querySelector('.ivm ' + s); if (!e || e.hidden) return null; const c = getComputedStyle(e), r = {};
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'color', 'backgroundColor', 'boxShadow', 'writingMode', 'transform', 'paddingTop', 'paddingLeft', 'borderTopWidth', 'borderTopColor', 'borderLeftWidth', 'borderRightWidth', 'borderTopLeftRadius', 'borderTopRightRadius']) r[k] = c[k];
    r.width = e.offsetWidth; return { r, text: e.textContent }; }, s);
  const same = async (what, a, b) => { const x = await look(a), y = await look(b); if (!x || !y) return ok(what + ': both show', false, `${a} ${!!x}, ${b} ${!!y}`);
    const diff = Object.keys(x.r).filter(k => x.r[k] !== y.r[k]).map(k => `${k}: ${x.r[k]} vs ${y.r[k]}`); ok(`${what} ("${x.text}")`, !diff.length, diff.join('; ')); ok(what + ': no arrow', !/[‹›]/.test(x.text));
    ok(what + ": the name as the note has it", await page.evaluate(([s, k]) => { const e = document.querySelector('.ivm ' + s); return getComputedStyle(e).textTransform === 'none' && e.textContent === document.querySelector(`.ivm-card-${k} .cardt`).textContent; }, [a, a.slice(7)])); };
  for (const [name, op, see] of [['solid', '94%', true], ['clear', '0%', true], ['switch-off', '0%', false]]) {
    await page.evaluate(([op, see]) => { const R = document.querySelector('.ivm'); R.style.setProperty('--rcop', op); R.classList.toggle('tabclr', see); }, [op, see]); await page.mouse.move(700, 500); await sleep(600); await shot(`${TAG}-${name}`);
    await same(`${name}: primary note's tab like Animations'`, '.edtab-left', '#anitab'); await same(`${name}: support note's tab like Links'`, '.edtab-right', '.hudtab'); }
  for (const [a, b] of [['.edtab-left', '#anitab'], ['.edtab-right', '.hudtab']]) { const h = []; for (const s of [a, b]) { await page.locator('.ivm ' + s).hover(); await sleep(400); h.push((await look(s)).r); } ok(`hover: ${a} like ${b}`, h[0].color === h[1].color && h[0].borderTopColor === h[1].borderTopColor, `${h[0].color} vs ${h[1].color}`); }
  /* a long name is cut short inside its tab, and emoji and Chinese turn with the letters (the shot needs an emoji font, or they're empty boxes) */
  await page.evaluate(() => { document.querySelector('.ivm').style.removeProperty('--rcop'); for (const k of ['left', 'right']) document.querySelector('.ivm .edtab-' + k).textContent = '📌🗺️🚀 地图 A rather long note name that goes on'; }); await page.mouse.move(700, 500); await sleep(300); await shot(`${TAG}-emoji`);
  for (const k of ['left', 'right']) ok(k + ' tab: emoji and Chinese turn with the letters', await page.evaluate(k => getComputedStyle(document.querySelector('.ivm .edtab-' + k)).textOrientation === 'sideways', k));
  /* each still opens its editor */
  for (const k of ['left', 'right']) { await page.locator('.ivm .edtab-' + k).click(); await sleep(900); ok(k + ' tab opens its editor', await page.evaluate(k => !document.querySelector('.ivm-card-' + k).hidden && document.querySelector('.ivm .edtab-' + k).hidden, k)); }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
