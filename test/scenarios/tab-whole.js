// the tucked Recents and Links tabs show their whole name and count ("Links · 12", never "Links · 1…"), whatever the font's letter width rounds to
// LS=<px> sets the tabs' letter spacing, to stand in for another font; makes its own notes, so run it on a throwaway vault
module.exports = async ({ page, sleep, shot }) => {
  let bad = 0; const LS = process.env.LS;
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  await page.evaluate(async () => { for (const n of [9, 12, 111]) { let b = ''; for (let i = 0; i < n; i++) { await app.vault.create(`T${n}x${i}.md`, 'x'); b += `[[T${n}x${i}]]\n`; } await app.vault.create(`Hub${n}.md`, b); } });
  await sleep(2000);
  await page.evaluate(() => { const s = app.plugins.plugins['ideaverse-maps'].data.state; s['iv-hudl'] = true; s['iv-hudcol'] = true; });
  if (LS) await page.addStyleTag({ content: `.ivm main .dtab.dtab.dtab{letter-spacing:${LS}px !important}` });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(3500);
  for (const h of [0, 520]) { await page.evaluate(h => { document.querySelector('.ivm').style.height = h ? h + 'px' : ''; }, h); await sleep(500);
    for (const n of [9, 12, 111]) { await page.locator('.ivm #q').fill('Hub' + n); await sleep(500); await page.keyboard.press('Enter'); await sleep(1200); await page.evaluate(() => document.activeElement && document.activeElement.blur());
      const R = await page.evaluate(() => ['.rectab', '.hudtab'].map(s => { const e = document.querySelector('.ivm ' + s); if (!e || e.hidden) return { s, need: 1, got: 0 }; const r = document.createRange(), c = getComputedStyle(e), px = k => parseFloat(c[k]) || 0; r.selectNodeContents(e);
        return { s: e.textContent, need: r.getBoundingClientRect().height + px('paddingTop') + px('paddingBottom') + px('borderTopWidth') + px('borderBottomWidth'), got: e.getBoundingClientRect().height }; }));
      for (const x of R) { const p = x.got >= x.need - .05; if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', `${h || 'full'} height, ${x.s}: needs ${x.need.toFixed(2)}, gets ${x.got.toFixed(2)}`); }
      if (n === 12) await shot(`tab-whole-${LS || 'font'}-${h}`); } }
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
