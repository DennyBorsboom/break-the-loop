'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-fields-'));
  const browser = await chromium.launch({ headless: true,
    ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const done = () => p.waitForFunction(() => !document.body.classList.contains('busy'));
  const values = () => p.locator('[data-field]').evaluateAll(nodes => nodes.map(n => Number(n.dataset.value)));
  try {
    await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    await p.locator('[data-game="original"]').click();
    assert.equal(await p.locator('[data-field]').count(), 9);
    assert.equal(await p.locator('[data-field][data-direction="downward"]').count(), 9);
    assert.deepEqual(await p.locator('[data-field] .external-field-value').allTextContents(), Array(9).fill('↓'));
    const baseline = await values();
    await p.locator('[data-field="0"]').focus(); await p.locator('[data-field="0"]').press('Enter');
    assert.equal(await p.locator('[data-type="field"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('[data-field="0"]').getAttribute('aria-pressed'), 'true');
    const width = Number(await p.locator('[data-field="0"] .external-field-meter').getAttribute('width'));
    const immediate = await p.evaluate(() => {
      const state = document.querySelector('#network').dataset.state;
      document.querySelector('#apply').click();
      return { before: state, after: document.querySelector('#network').dataset.state,
        value: Number(document.querySelector('[data-field="0"]').dataset.value) };
    });
    assert.equal(immediate.before, immediate.after, 'A field treatment does not reset symptom intensity.');
    assert.ok(Math.abs(immediate.value-(-2.02)) < 1e-12);
    assert.ok(Number(await p.locator('[data-field="0"] .external-field-meter').getAttribute('width')) > width);
    const changed = await values();
    for (let i = 1; i < 9; i++) assert.equal(changed[i], baseline[i]);
    assert.ok(await p.locator('[data-field="0"]').evaluate(n => n.classList.contains('field-changed')));
    await done();
    await p.screenshot({ path: path.join(folder, 'fields-treated.png'), fullPage: true });
    await p.locator('#undo').click();
    assert.deepEqual(await values(), baseline);
    assert.equal(await p.locator('[data-field="0"]').getAttribute('data-direction'), 'downward');
    assert.equal(await p.locator('.field-changed').count(), 0);
    await p.locator('#choose-game').click();
    await p.locator('[data-game="custom"]').click();
    await p.locator('#builder-starter').click();
    assert.equal(await p.locator('[data-builder-field]').count(), 3);
    await p.locator('[data-builder-field="0"]').focus(); await p.locator('[data-builder-field="0"]').press('Enter');
    await p.locator('#builder-beta').fill('0.5');
    assert.equal(await p.locator('[data-builder-field="0"]').getAttribute('data-direction'), 'upward');
    await p.locator('[data-builder-field="1"]').focus(); await p.locator('[data-builder-field="1"]').press('Enter');
    await p.locator('#builder-beta').fill('0');
    assert.equal(await p.locator('[data-builder-field="1"]').getAttribute('data-direction'), 'neutral');
    await p.locator('#builder-dialog').screenshot({ path: path.join(folder, 'builder-fields.png') });
    await p.locator('#builder-play').click();
    assert.deepEqual(await values(), [.5, 0, -1]);
    assert.deepEqual(await p.locator('[data-field] .external-field-value').allTextContents(), ['+0.50', '0.00', '−1.00']);
    await p.locator('#magnitude-field').fill('1');
    await p.locator('[data-field="0"]').focus(); await p.locator('[data-field="0"]').press('Enter');
    await p.locator('#apply').click(); await done();
    assert.equal(await p.locator('[data-field="0"]').getAttribute('data-direction'), 'downward');
    assert.ok(Math.abs((await values())[0] - (-.5)) < 1e-12, 'A treatment can move a positive field through zero.');
    await p.setViewportSize({ width: 390, height: 1000 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: path.join(folder, 'fields-mobile.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('External-field checks passed: always-visible signed fields, zero fields, keyboard selection, numerical updates, unchanged immediate intensity, isolated treatment, undo, builder preview, sign crossing and mobile layout.');
    console.log('Screenshots: ' + folder);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
