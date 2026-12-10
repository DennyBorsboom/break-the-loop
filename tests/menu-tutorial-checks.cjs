'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'depression-game-modes-'));
  const browser = await chromium.launch({ headless: true,
    ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const state = () => p.locator('#network').getAttribute('data-state').then(JSON.parse);
  const done = () => p.waitForFunction(() => !document.body.classList.contains('busy'));
  async function home() { await p.locator('#choose-game').click(); assert.ok(await p.locator('#game-menu').isVisible()); }
  try {
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    assert.equal(await p.locator('[data-game]').count(), 4);
    assert.ok(await p.locator('#game-area').isHidden());
    assert.deepEqual(await p.locator('.game-choice > strong').allTextContents(), ['Tutorial', 'Depression network', 'Change the depression network', 'Build your own network']);
    assert.ok(!(await p.locator('#game-menu').innerText()).includes('Park'));
    await p.screenshot({ path: path.join(folder, 'menu-desktop.png'), fullPage: true });
    await p.locator('[data-game="original"]').click();
    assert.ok(await p.locator('#open-builder').isHidden());
    assert.ok(await p.locator('#time-panel').isHidden());
    assert.ok(await p.locator('.forecast-area').isHidden());
    assert.equal(await p.locator('[data-magnitude]:visible').count(), 0);
    assert.equal(await p.locator('.intervention:visible').count(), 4);
    assert.ok(!(await p.locator('.model-picker').innerText()).includes('Park'));
    await p.locator('[data-node="0"]').focus(); await p.locator('[data-node="0"]').press('Enter');
    const first = await p.evaluate(() => { document.querySelector('#apply').click(); return JSON.parse(document.querySelector('#network').dataset.state); });
    assert.ok(Math.abs(first[0] - .67) < 1e-12);
    await done(); await home();
    await p.locator('[data-game="custom"]').click();
    assert.ok(await p.locator('#builder-dialog').isVisible());
    assert.equal(await p.locator('[data-builder-node]').count(), 1);
    assert.equal(await p.locator('[data-builder-edge]').count(), 0);
    await p.locator('#builder-play').click();
    assert.equal(await p.locator('[data-node]').count(), 1);
    assert.equal(await p.locator('[data-magnitude]:visible').count(), 4);
    await home();
    await p.locator('[data-game="adapt"]').click();
    assert.equal(await p.locator('[data-builder-node]').count(), 9);
    await p.locator('#close-builder').click();
    await p.locator('#magnitude-node').fill('0.8');
    await home(); await p.locator('[data-game="original"]').click();
    assert.equal(await p.locator('#magnitude-node').inputValue(), '0.25', 'Standard mode resets earlier experimental settings.');
    await p.screenshot({ path: path.join(folder, 'standard-game.png'), fullPage: true });
    for (const [type, target] of [['field', 5], ['field', 4], ['field', 0], ['edge', 10], ['field', 2]]) {
      await p.locator(`[data-type="${type}"]`).click();
      const item = p.locator(`[data-${type === 'edge' ? 'edge' : 'node'}="${target}"]`);
      await item.focus(); await item.press('Enter');
      await p.locator('#apply').click(); await done();
    }
    assert.ok(await p.locator('#victory-award').isVisible(), 'The beginner game has an actual five-coin winning path.');
    await home(); await p.locator('[data-game="tutorial"]').click();
    assert.ok(await p.locator('#tutorial-panel').isVisible());
    assert.ok(await p.locator('.treatment-panel').isHidden());
    assert.ok(await p.locator('.metrics').isHidden());
    assert.match(await p.locator('#tutorial-step-label').innerText(), /STEP 1 OF 7/);
    await p.locator('#tutorial-next').click(); // Observe the network.
    await p.locator('#tutorial-demo').click(); await done();
    assert.match(await p.locator('#tutorial-observation').innerText(), /Waiting alone/);
    await p.locator('#tutorial-next').click(); // State intervention.
    const changed = await p.evaluate(() => { document.querySelector('#tutorial-demo').click(); return JSON.parse(document.querySelector('#network').dataset.state); });
    assert.ok(Math.abs(changed[0] - .67) < 1e-12);
    assert.ok(await p.locator('#tutorial-next').isDisabled());
    await done();
    assert.match(await p.locator('#tutorial-observation').innerText(), /drops immediately/);
    for (const [step, marker] of [[4, 'self'], [5, 'field'], [6, 'edge']]) {
      await p.locator('#tutorial-next').click();
      assert.match(await p.locator('#tutorial-step-label').innerText(), new RegExp(`STEP ${step} OF 7`));
      const before = await state(); await p.locator('#tutorial-demo').click();
      if (marker === 'self') assert.equal(await p.locator('[data-self-loop="0"]').getAttribute('data-weight'), '0.15');
      if (marker === 'field') {
        assert.ok(Math.abs(Number(await p.locator('[data-field="0"]').getAttribute('data-value')) - (-2.02)) < 1e-12);
        assert.equal(await p.locator('[data-field="0"]').getAttribute('data-direction'), 'downward');
      }
      if (marker === 'edge') assert.equal(Number(await p.locator('[data-connection="0:1"]').getAttribute('data-weight')), .165);
      await done();
      assert.ok((await p.locator('#tutorial-observation').innerText()).length > 20);
      assert.equal(before.length, 9);
    }
    await p.screenshot({ path: path.join(folder, 'tutorial.png'), fullPage: true });
    await p.locator('#tutorial-next').click();
    await p.locator('#tutorial-next').click(); // Start the standard game.
    assert.ok(await p.locator('#tutorial-panel').isHidden());
    assert.ok(await p.locator('#open-builder').isHidden());
    assert.deepEqual(await state(), Array(9).fill(.92));
    assert.match(await p.locator('#coin-count').innerText(), /6/);
    await home();
    await p.setViewportSize({ width: 390, height: 1000 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: path.join(folder, 'menu-mobile.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('Mode checks passed: four opening choices, plain-language standard mode, fixed strengths, separate editors, seven tutorial steps, real intervention demonstrations, no tutorial spending and a fresh standard game.');
    console.log('Screenshots: ' + folder);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
