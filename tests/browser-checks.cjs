'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kyuri-sliders-'));
  const file = path.join(folder, 'game.html');
  fs.copyFileSync(path.resolve(__dirname, '..', 'index.html'), file);
  const url = pathToFileURL(file).href;
  const browser = await chromium.launch({
    ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}),
    headless: true
  });
  const errors = [], requests = [];
  async function open(width = 1440, motion = 'reduce') {
    const p = await browser.newPage({ viewport: { width, height: 1100 }, reducedMotion: motion });
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (r.url() !== url) requests.push(r.url()); });
    await p.goto(url);
    await p.locator('[data-game="adapt"]').click();
    await p.locator('#close-builder').click();
    return p;
  }
  const levels = p => p.locator('#network').getAttribute('data-state').then(JSON.parse);
  const coins = async p => Number((await p.locator('#coin-count').innerText()).match(/^\d+/)[0]);
  const done = p => p.waitForFunction(() => !document.body.classList.contains('busy'));
  async function strength(p, type, value) {
    await p.locator(`[data-magnitude="${type}"]`).fill(String(value));
  }
  async function select(p, type, target) {
    await p.locator(`[data-type="${type}"]`).click();
    const item = p.locator(`[data-${type === 'edge' ? 'edge' : 'node'}="${target}"]`);
    await item.focus(); await item.press('Enter');
  }
  try {
    const p = await open();
    assert.equal(await p.locator('[data-model]').count(), 0);
    assert.equal(await p.locator('[data-magnitude]').count(), 4);
    assert.equal(await p.locator('[data-node]').count(), 9);
    assert.equal(await p.locator('[data-self-loop]').count(), 9);
    assert.equal(await p.locator('.edge-visible[marker-end]').count(), 21);
    assert.deepEqual(await p.locator('.intervention-price').allTextContents(), Array(4).fill('1 coin'));
    assert.deepEqual(await levels(p), Array(9).fill(.92));
    assert.ok(!(await p.locator('body').innerText()).includes('Ising'));
    await select(p, 'node', 5);
    await strength(p, 'node', .4);
    assert.match(await p.locator('#target-description').innerText(), /92% → 52%/);
    await strength(p, 'node', 0);
    assert.ok(await p.locator('#apply').isDisabled());
    assert.ok(await p.locator('#buy-forecast').isDisabled());
    await strength(p, 'node', .4);
    const appliedNode = await p.evaluate(() => {
      document.querySelector('#apply').click();
      return JSON.parse(document.querySelector('#network').dataset.state);
    });
    assert.equal(await coins(p), 5);
    assert.ok(Math.abs(appliedNode[5] - .52) < 1e-12);
    assert.ok(await p.locator('[data-magnitude="node"]').isDisabled());
    await done(p);
    const firstPath = await levels(p);
    assert.notEqual(firstPath[5], .52);
    assert.match(await p.locator('#history').innerText(), /40 percentage points/);
    await p.locator('#undo').click();
    assert.deepEqual(await levels(p), Array(9).fill(.92));
    assert.equal(await coins(p), 4, 'Undo retains earlier spending.');
    assert.equal(await p.locator('#model-time').innerText(), 't = 0.0');
    await select(p, 'node', 5); await p.locator('#apply').click(); await done(p);
    assert.deepEqual(await levels(p), firstPath, 'Undo restores the random sequence.');

    const q = await open();
    await select(q, 'edge', 0); await strength(q, 'edge', .25);
    assert.match(await q.locator('#target-description').innerText(), /0.33 → 0.2475/);
    const initial = await levels(q);
    await q.locator('#buy-forecast').click();
    assert.equal(await coins(q), 5);
    const forecast = await q.locator('#forecast-result').innerText();
    assert.match(forecast, /25% of current strength/);
    assert.deepEqual(await levels(q), initial);
    assert.equal(await q.locator('#model-time').innerText(), 't = 0.0');
    await strength(q, 'edge', .5);
    assert.ok(await q.locator('#forecast-result').isHidden(), 'A changed dose cannot reuse another dose’s forecast.');
    assert.ok(await q.locator('#buy-forecast').isEnabled());
    await strength(q, 'edge', .25);
    assert.equal(await q.locator('#forecast-result').innerText(), forecast);
    assert.ok(await q.locator('#buy-forecast').isDisabled());
    await q.locator('#apply').click();
    assert.equal(await coins(q), 4);
    assert.equal(Number(await q.locator('[data-connection="0:1"]').getAttribute('data-weight')), .2475);
    assert.equal(await q.locator('.edge-visible[marker-end]').count(), 21, 'Partial weakening retains the directed arrow.');
    await done(q);
    await q.locator('#undo').click();
    assert.equal(Number(await q.locator('[data-connection="0:1"]').getAttribute('data-weight')), .33);
    assert.deepEqual(await levels(q), initial);
    assert.equal(await coins(q), 3);

    const r = await open();
    await select(r, 'self', 5); await strength(r, 'self', .5);
    assert.match(await r.locator('#target-description').innerText(), /0.3 → 0.15/);
    const selfState = await r.evaluate(() => {
      document.querySelector('#apply').click();
      return JSON.parse(document.querySelector('#network').dataset.state);
    });
    assert.equal(await r.locator('[data-self-loop="5"]').getAttribute('data-weight'), '0.15');
    assert.deepEqual(selfState, initial);
    await done(r);
    await select(r, 'self', 5); await r.locator('#apply').click();
    assert.equal(await r.locator('[data-self-loop="5"]').getAttribute('data-weight'), '0.075');
    await done(r);
    await select(r, 'field', 5); await strength(r, 'field', .6);
    assert.match(await r.locator('#target-description').innerText(), /-0.61 → -1.21/);
    const beforeField = await levels(r);
    const fieldState = await r.evaluate(() => {
      document.querySelector('#apply').click();
      return JSON.parse(document.querySelector('#network').dataset.state);
    });
    assert.deepEqual(fieldState, beforeField);
    await done(r);

    const win = await open();
    for (const [type, target, amount] of [['field', 5, 1.5], ['field', 0, 1.5], ['edge', 11, 1]]) {
      await select(win, type, target); await strength(win, type, amount);
      await win.locator('#apply').click(); await done(win);
    }
    assert.ok(await win.locator('#victory-award').isVisible(), 'A real six-coin strategy can still win.');
    assert.ok((await levels(win)).every(x => x <= .10));

    const mobile = await open(390);
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobile.locator('#magnitude-edge').focus();
    await mobile.locator('#magnitude-edge').press('ArrowRight');
    assert.equal(await mobile.locator('#magnitude-edge').inputValue(), '0.3');
    assert.match(await mobile.locator('#magnitude-edge-value').innerText(), /30%/);
    await mobile.screenshot({ path: path.join(folder, 'mobile.png'), fullPage: true });
    const desktop = await open();
    await desktop.screenshot({ path: path.join(folder, 'desktop.png'), fullPage: true });
    assert.deepEqual(errors, []); assert.deepEqual(requests, [], 'Portable page makes no network requests.');
    console.log('Browser checks passed: dose previews, fixed prices, partial edges, self-feedback, field changes, forecast cache, undo/RNG, victory, keyboard controls, mobile layout and offline loading.');
    console.log('Screenshots: ' + folder);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
