import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const PORT = 5181;
const BASE = `http://127.0.0.1:${PORT}`;

function findChromium() {
  const bases = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
  ].filter(Boolean);
  for (const base of bases) {
    if (!fs.existsSync(base)) continue;
    const dirs = fs
      .readdirSync(base)
      .filter((d) => d.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of dirs) {
      const candidates = [
        path.join(base, dir, 'chrome-win64', 'chrome.exe'),
        path.join(base, dir, 'chrome-win', 'chrome.exe'),
        path.join(base, dir, 'chrome-linux', 'chrome'),
        path.join(base, dir, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}

async function launchChromium() {
  const executablePath = findChromium();
  try {
    return await chromium.launch({ headless: true, executablePath });
  } catch (err) {
    if (!executablePath) throw err;
    return chromium.launch({ headless: true });
  }
}

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${message}`);
};

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: PORT, strictPort: true },
});
await server.listen();
console.log(`smoke: dev server on ${BASE}`);

const browser = await launchChromium();

try {
  const viewports = [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'mobile', width: 375, height: 812 },
  ];

  for (const vp of viewports) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${BASE}/#splash`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(vp.name === 'desktop' ? 1200 : 600);
    check((await page.locator('h1').innerText()) === 'KINETIQ', `${vp.name}: splash renders`);
    check(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      `${vp.name}: no horizontal overflow on splash`,
    );

    await page.getByRole('button', { name: /enter studio/i }).click();
    await page
      .waitForFunction(() => !document.querySelector('.shutter-gate'), null, { timeout: 4000 })
      .catch(() => {});
    await page.waitForTimeout(500);
    check((await page.locator('.exercise-list [role=radio]').count()) === 4, `${vp.name}: exercise list present`);
    await page.locator('.exercise-list [role=radio]').first().focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    const keyboard = await page.evaluate(() => ({
      activeId: document.activeElement?.id,
      checked: document.querySelector('.exercise-list [role=radio][aria-checked="true"]')?.textContent?.trim(),
    }));
    check(
      keyboard.activeId === 'exercise-option-armRaise' && /arm raise/i.test(keyboard.checked || ''),
      `${vp.name}: exercise radiogroup supports arrow keys`,
    );
    await page.locator('.exercise-list [role=radio]').first().click();
    check(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      `${vp.name}: no horizontal overflow on home`,
    );

    await page.getByRole('button', { name: /simulated rig demo/i }).click();
    await page.waitForSelector('.workout-stage.is-active', { timeout: 8000 });
    await page.waitForSelector('.odometer', { timeout: 8000 });
    await page
      .waitForFunction(
        () => {
          const el = document.querySelector('.odometer');
          return Boolean(el && !/^0 reps/.test(el.getAttribute('aria-label') || ''));
        },
        null,
        { timeout: 12000 },
      )
      .catch(() => {});
    await page.waitForTimeout(350);
    const repLabel = await page
      .locator('.odometer')
      .getAttribute('aria-label', { timeout: 3000 })
      .catch(() => 'missing');
    check(Boolean(repLabel && !/^0 reps/.test(repLabel)), `${vp.name}: simulated reps counted (${repLabel})`);

    if (vp.name === 'mobile') {
      const fit = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
      }));
      check(fit.scrollHeight <= fit.innerHeight + 1, `mobile: workout fits viewport (${fit.scrollHeight} <= ${fit.innerHeight})`);
    }

    const stop = page.locator('.hold-stop-btn');
    const box = await stop.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(850);
    await page.mouse.up();
    await page.waitForTimeout(1200);

    check(page.url().includes('#summary'), `${vp.name}: hold-to-stop opens summary`);
    check((await page.locator('.muybridge-plate').count()) >= 1, `${vp.name}: Muybridge plates rendered`);
    check(
      (await page.evaluate(() => (document.body.innerText.match(/\u2014/g) || []).length)) === 0,
      `${vp.name}: no visible em dashes on summary`,
    );
    check(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      `${vp.name}: no horizontal overflow on summary`,
    );

    await page.locator('.kinetiq-nav-btn', { hasText: 'Log' }).click();
    await page.waitForTimeout(400);
    check((await page.locator('.ledger').count()) > 0, `${vp.name}: progress ledger present`);

    await page.locator('.kinetiq-nav-btn', { hasText: 'Lab' }).click();
    await page.waitForTimeout(400);
    check((await page.locator('h1').innerText()).toLowerCase() === 'testlab', `${vp.name}: testlab renders`);

    await page.locator('.kinetiq-nav-btn', { hasText: 'Setup' }).click();
    await page.waitForTimeout(400);
    const focusOk = await page.evaluate(() => {
      const input = document.querySelector('input[type=password]');
      if (!input) return false;
      input.focus();
      const style = getComputedStyle(input);
      return style.outlineStyle !== 'none' && style.outlineWidth !== '0px';
    });
    check(focusOk === true, `${vp.name}: text input keeps a visible focus outline`);

    await page.locator('.profile-trigger').click();
    await page.waitForTimeout(150);
    const popoverOpen = await page.locator('.profile-popover').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const popoverClosed = await page.locator('.profile-popover').count();
    check(popoverOpen === 1 && popoverClosed === 0, `${vp.name}: tester popover opens and closes on Escape`);

    check(errors.length === 0, `${vp.name}: no console/page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await ctx.close();
  }

  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto(`${BASE}/#splash`, { waitUntil: 'networkidle' });
  await reducedPage.waitForTimeout(800);
  const titleOpacity = await reducedPage.evaluate(() => {
    const el = document.querySelector('[data-splash-title]');
    return el ? getComputedStyle(el).opacity : 'missing';
  });
  check(titleOpacity === '1', 'reduced-motion: splash title visible');
  await reduced.close();

  const embedCtx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const embedPage = await embedCtx.newPage();
  await embedPage.goto(`${BASE}/examples/embed.html`, { waitUntil: 'networkidle' });
  check(
    (await embedPage.locator('h1').innerText()).toLowerCase() === 'kinetiq sdk embed',
    'embed: standalone example renders',
  );
  await embedCtx.close();
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`\nSMOKE FAILED (${failures.length})`);
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
console.log('\nSMOKE PASSED');
