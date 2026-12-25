// Display shows a row only on maps where it does something. Flips each row, shown or not, on each map and compares the picture:
// a shown row must change it, a hidden one must not, and flipping Starfield link colors must not move the map.
// ROWS=<|-separated row names>, VIEWS=<comma list of v:<data-v> or button ids>, EDS=1, STY=<Arena's look>, NOTE=<title> (Home for Skyline and Tree, where a small note's lines are too short or hidden), HOLO=1, EDITM=0; makes its own notes, so run it on a throwaway vault
module.exports = async ({ page, sleep, shot }) => {
  const VIEWS = (process.env.VIEWS || 'v:emergence,gotreemap,goarena').split(','), EM = process.env.EDITM !== '0'; let bad = 0;
  const ROWS = (process.env.ROWS || 'Book cover shapes|Show all links|Starfield link colors|Collection links in coral|Note mini-previews').split('|');
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(async ([EM, STY, HOLO, EMC]) => { const mk = (n, b) => app.vault.create(n + '.md', b), d = `created: ${new Date().getFullYear()}-0`;   // this year, so Calendar, Lifeline and Spiral show them
    for (const [i, x] of ['up', 'rel', 'coll', 'by', 'text', 'low'].entries()) await mk('P-' + x, `---\n${d}${i < 4 ? i + 1 : i + 2}-1${i}\n---\n[[P-up]] [[P-by]] [[P-low]]`);
    const rl = app.metadataCache.resolvedLinks, [h1, h2] = app.vault.getMarkdownFiles().sort((a, b) => Object.keys(rl[b.path] || {}).length - Object.keys(rl[a.path] || {}).length).map(f => f.basename);   // two hubs, so some of its lines leave its own tower on Skyline
    await mk('Probe', `---\nup: "[[P-up]]"\nrelated: "[[P-rel]]"\ncollections: ["[[P-coll]]", "[[${h1}]]"]\nby: "[[P-by]]"\n${d}5-05\n---\n[[P-text]] [[P-low]] [[Home]] [[${h2}]]`);
    const home = app.vault.getMarkdownFiles().find(f => f.basename === 'Home'); await app.vault.process(home, t => t + '\n[[P-coll]] [[P-rel]]'); await app.fileManager.processFrontMatter(home, f => { f.collections = [`[[${h2}]]`]; });
    const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-editm'] = EM; s['iv-hudl'] = false; s['iv-arena'] = ['P-up.md', 'P-rel.md', 'P-coll.md', 'P-by.md', 'P-text.md', 'Home.md']; if (STY) s['iv-arsty'] = STY; if (HOLO) s['iv-holo'] = true; if (EMC) s['iv-emcover'] = true; }, [EM, process.env.STY, !!process.env.HOLO, !!process.env.EMC]);
  await sleep(1500);
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3000); await page.locator('.ivm #q').fill(process.env.NOTE || 'Probe'); await sleep(400); await page.keyboard.press('Enter'); await sleep(1200); await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.evaluate(() => { window.__pd = async (a, b) => { const px = async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), x = new OffscreenCanvas(im.width, im.height).getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
      const A = await px(a), B = await px(b); let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 24) n++; return n; }; });
  // the legend, the trail, the orb tabs and the editors follow the link colors everywhere: only the map itself counts (EDS=1 keeps the editors)
  await page.addStyleTag({ content: (process.env.EDS ? '' : '.ivm-card-left,.ivm-card-right{visibility:hidden !important}') + '.ivm .legend,.ivm .trail,.ivm #animdock,.ivm .zoom,.ivm header .search,.ivm .ivm-orbs{visibility:hidden !important}' });
  const cap = async () => (await page.screenshot()).toString('base64'), diff = (a, b) => page.evaluate(([a, b]) => __pd(a, b), [a, b]);
  const flip = (t, back) => page.evaluate(([t, back]) => { const e = [...document.querySelectorAll('.ivm #disppop > *')].find(x => x.textContent.trim().startsWith(t)); if (!e) return null; const c = e.querySelector('input[type=checkbox]'), r = e.querySelector('input[type=range]');
    if (c) c.click(); else if (r) { if (!back) window.__w = r.value; r.value = back ? window.__w : r.min; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change', { bubbles: true })); } else { const b = [...e.querySelectorAll('button')]; if (!back) window.__w = b.findIndex(x => x.getAttribute('aria-pressed') === 'true'); b[back ? window.__w : b.length - 1].click(); } return true; }, [t, back]);
  for (const v of VIEWS) {
    await page.evaluate(v => { const b = document.querySelector(v.startsWith('v:') ? `.ivm [data-v="${v.slice(2)}"]:not([aria-pressed="true"])` : '.ivm #' + v); if (b) b.click(); document.body.click(); }, v); await page.mouse.move(700, 20); await sleep(2600);
    const shown = await page.evaluate(() => { const b = document.querySelector('.ivm #dispbtn'); b.click(); const r = [...document.querySelectorAll('.ivm #disppop > *')].filter(e => e.offsetHeight > 0).map(e => e.textContent.trim()); b.click(); return r; });
    const q0 = await cap(); await sleep(400); const noise = await diff(q0, await cap()), L = [];
    for (const t of ROWS) { const a = await cap(); if (!await flip(t)) { L.push(`${t}: no such row`); continue; } await sleep(t === 'Note mini-previews' ? 900 : 450); const b = await cap(); await flip(t, true); await sleep(450); const c = await cap(), d = await diff(a, b), e = await diff(a, c), on = shown.some(x => x.startsWith(t)), works = d > noise * 1.5;
      const no = on !== works, moved = t.startsWith('Starfield') && e > noise * 1.5; if (noise < 50 && (no || moved)) bad++; L.push(`${no || moved ? '**' : ''}${t.slice(0, 16)} ${on ? 'shown' : 'hidden'} ${d}px${moved ? ` MOVED ${e}` : ''}`); }
    console.log((await page.evaluate(() => (document.querySelector('.ivm #vcur') || {}).textContent) || v).trim() + ` [${v}] noise ${noise}: ` + L.join(' | ')); if (process.env.SH) await shot('ds-' + v.replace(':', '-')); }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
