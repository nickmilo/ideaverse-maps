// The Starship's mouse: the wheel zooms on the note you're at (at any Obsidian zoom), a right-drag orbits it, a left drag still only steers
// any vault with a Home note; PART=1 to 3 runs one part (each takes under a minute)
module.exports = async ({ page, sleep, shot }) => {
  const TAG = process.env.TAG || 'sm'; let bad = 0; const ok = (name, p, more) => { if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', name, more || ''); };
  await page.evaluate(() => { for (const sp of [app.workspace.leftSplit, app.workspace.rightSplit]) if (sp && !sp.collapsed) sp.collapse(); });
  for (let t = 0; t < 6; t++) { await page.evaluate(() => app.commands.executeCommandById('ideaverse-maps:open')); try { await page.waitForSelector('.ivm canvas', { timeout: 15000 }); break; } catch (e) { /* not yet */ } }
  await sleep(4000); await page.locator('.ivm #q').fill('Home'); await sleep(600); await page.keyboard.press('Enter'); await sleep(2000);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.evaluate(() => document.querySelector('.ivm #vseg button[data-v="stars"]').click()); await sleep(2500);
  if (await page.evaluate(() => document.querySelector('.ivm').dataset.view !== 'cockpit')) await page.evaluate(() => document.querySelector('.ivm #gocockpit').click());
  await sleep(6000);
  const S = () => page.evaluate(() => { const l = app.workspace.getLeavesOfType(app.workspace.activeLeaf.view.getViewType())[0], d = l.view.debug.__ckp(), v = d.P.map((p, q) => p - d.T[q]), r = Math.hypot(...v), g = [Math.sin(d.yaw) * Math.cos(d.pit), Math.sin(d.pit), Math.cos(d.yaw) * Math.cos(d.pit)];
    return { r, u: v.map(q => q / r), off: Math.acos(Math.max(-1, Math.min(1, -(g[0] * v[0] + g[1] * v[1] + g[2] * v[2]) / r))) * 180 / Math.PI, yaw: d.yaw, pit: d.pit, c: d.c, v: d.v, P: d.P, view: d.view, dr: d.dr }; });
  const turn = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.u[0] * b.u[0] + a.u[1] * b.u[1] + a.u[2] * b.u[2]))) * 180 / Math.PI, f = v => (+v).toFixed(2);
  const box = await page.evaluate(() => { const q = [...document.querySelectorAll('.ivm canvas')].map(c => c.getBoundingClientRect()).filter(r => r.width > 400).pop(); return [q.left, q.top, q.width, q.height]; }), mx = box[0] + box[2] / 2, my = box[1] + box[3] / 2 - 60;
  const drag = async (button, dx, dy, look) => { await page.mouse.move(mx, my); await page.mouse.down({ button }); for (let q = 1; q <= 10; q++) { await page.mouse.move(mx + dx * q / 10, my + dy * q / 10); await sleep(30); } if (look) await look(); await page.mouse.up({ button }); await sleep(900); };
  await page.mouse.move(mx, my); let a = await S(), b; const c0 = a.c; console.log('start', JSON.stringify(a)); await shot(TAG + '-0');
  ok('in the Starship at a note', a.view === 'cockpit' && a.c >= 0);
  const P_ = process.env.PART; if (!P_ || P_ === '1') {
  for (const st of [100, 83.33333, 66.66667, 120, 8.33]) for (const dir of [-1, 1]) { const n_ = st < 20 ? 24 : 2; a = await S(); for (let q = 0; q < n_; q++) { await page.mouse.wheel(0, dir * st); await sleep(20); } await sleep(1100); b = await S();
    const want = Math.exp(dir * st * n_ * .0018); ok(`wheel steps of ${st}, ${dir < 0 ? 'in' : 'out'}`, Math.abs(b.r / a.r / want - 1) < .02 && turn(a, b) < .5 && b.off < 1.5, `distance ${f(a.r)} → ${f(b.r)}, wanted ×${f(want)}, note ${f(b.off)}° off centre`); }
  a = await S(); await drag('left', 160, 60); b = await S(); ok('left drag steers and stays put', turn(a, b) < .5 && Math.abs(b.r / a.r - 1) < .01 && b.off > 10, `note ${f(b.off)}° off centre`);
  a = b; await page.mouse.move(mx, my); await page.mouse.wheel(0, -100); await sleep(1200); b = await S(); ok('zooming brings the note back to the middle', b.off < 1.5 && b.r < a.r, `${f(a.off)}° → ${f(b.off)}°`); await shot(TAG + '-1');
  }
  if (!P_ || P_ === '2') {
  for (const [nm, dx, dy] of [['right', 180, 0], ['left', -180, 0], ['down', 0, 120], ['up', 0, -120], ['diagonal', 120, 90]]) { a = await S(); await drag('right', dx, dy); b = await S(); const deg = Math.hypot(dx * Math.min(Math.hypot(a.u[0], a.u[2]), Math.hypot(b.u[0], b.u[2])), dy) * .006 * 180 / Math.PI;   // a level turn covers less ground high above the note
    ok(`right-drag ${nm} orbits`, turn(a, b) > deg * .85 && turn(a, b) < deg * 1.2 && Math.abs(b.r / a.r - 1) < .01 && b.off < 1.5, `${f(turn(a, b))}° round, ${f(deg)}° expected, distance ${f(a.r)} → ${f(b.r)}`); }
  await shot(TAG + '-2');
  // the near side of the sky follows your hand: a point between the ship and the note, before and after, as the ship's camera sees it
  const cam = (p, S_) => { const d = p.map((q, i) => q - S_.P[i]), cy = Math.cos(S_.yaw), sy = Math.sin(S_.yaw), cp = Math.cos(S_.pit), sp = Math.sin(S_.pit), x = d[0] * cy - d[2] * sy, z = d[0] * sy + d[2] * cy, zc = z * cp + d[1] * sp; return [x / zc, (d[1] * cp - z * sp) / zc, zc]; };
  const hand = async (nm, dx, dy) => { const a = await S(), T = a.P.map((p, q) => p - a.u[q] * a.r), p = T.map((t, q) => t + a.u[q] * a.r * .3); await drag('right', dx, dy); const b = await S(), [x, y, z] = cam(p, b), t = cam(T, b); ok(nm, z > 0 && Math.abs(t[0]) < .02 && Math.abs(t[1]) < .02 && (dx ? x * Math.sign(dx) > .02 : y * Math.sign(dy) > .02), `near side moved ${f(x)}, ${f(y)}`); };
  await hand('near side follows a drag right', 60, 0); await hand('near side follows a drag down', 0, 60);
  // right over the top, all the way round, with no spin on the way
  { let worst = 0, flips = 0, last = await S(); await page.mouse.move(mx, my - 250); for (let k = 0; k < 3; k++) { await page.mouse.move(mx, my - 250); await page.mouse.down({ button: 'right' }); for (let q = 1; q <= 25; q++) { await page.mouse.move(mx, my - 250 + 16 * q); await sleep(30); const s = await S(); worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(s.yaw - last.yaw), Math.cos(s.yaw - last.yaw))) * 180 / Math.PI); if (Math.cos(s.pit) * Math.cos(last.pit) < 0) flips++; last = s; if (s.off > 6) worst = Math.max(worst, 100 + s.off); } await page.mouse.up({ button: 'right' }); await sleep(300); }
    ok('over the top: no spin, note stays in the middle', worst < 8 && flips >= 2, `worst ${f(worst)}, over a pole ${flips} times`);
    for (let k = 0; k < 8 && Math.cos((await S()).pit) > -.3; k++) await drag('right', 0, 90);
    ok('now upside down', Math.cos((await S()).pit) < 0); await hand('upside down: near side follows a drag right', 40, 0); await hand('upside down: near side follows a drag down', 0, 40); }
  a = await S(); await page.mouse.click(mx + 5, my, { button: 'right' }); await sleep(500); b = await S(); ok('a plain right-click does nothing', turn(a, b) < .5 && b.off < 2 && !b.dr && !(await page.evaluate(() => document.querySelectorAll('.menu').length)));
  }
  if (!P_ || P_ === '3') {
  for (let q = 0; q < 40; q++) await page.mouse.wheel(0, -300); await sleep(1500); b = await S(); ok('zoom in stops short of the note', b.r >= 55 && b.r < 70 && b.c === c0, f(b.r)); await shot(TAG + '-near');
  for (let q = 0; q < 60; q++) await page.mouse.wheel(0, 300); await sleep(1800); a = await S(); await page.mouse.wheel(0, 300); await sleep(800); b = await S(); ok('zoom out stops', Math.abs(a.r / b.r - 1) < .01 && b.off < 2 && b.c === c0, f(b.r)); await shot(TAG + '-far');
  for (let q = 0; q < 8; q++) await page.mouse.wheel(0, -300); await sleep(1500);
  a = await S(); await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); await page.keyboard.up('Control'); await sleep(700); b = await S(); ok('Ctrl + wheel still flies', Math.hypot(...b.P.map((p, q) => p - a.P[q])) > 60, `${f(a.r)} → ${f(b.r)}`);
  a = await S(); await page.mouse.wheel(60, 0); await sleep(300); b = await S(); ok('a sideways scroll turns', Math.abs(b.yaw - a.yaw) > .1);
  // with Orbit running, the zoom holds and the ship keeps circling
  await page.mouse.wheel(0, -100); await sleep(1200); await page.keyboard.press('g'); await sleep(1500); a = await S(); await page.mouse.wheel(0, -200); await sleep(1500); b = await S(); const on_ = turn(a, b); a = b; await sleep(1200); b = await S(); ok('zoom while Orbit runs', on_ > 1 && turn(a, b) > 1 && Math.abs(b.r / a.r - 1) < .02, `${f(on_)}°, then ${f(turn(a, b))}°`); await page.keyboard.press('g');
  }
  ok('still at the same note', (await S()).c === c0);
  console.log(bad ? `${bad} FAILED` : 'all passed'); };
