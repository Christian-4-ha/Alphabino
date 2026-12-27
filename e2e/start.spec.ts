import { expect, test } from '@playwright/test';
import { addChildren, addNotch, createFirstChild, expectFits, expectTapSize, fakeVoice, openSettings, sizes, speechLog } from './helpers';

test.use({ hasTouch: true, viewport: sizes['iPad quer'] });

test('the built app starts and serves its pictures', async ({ page, request }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Alphabino' })).toBeVisible();
  expect((await request.get('pictures/giraffe.svg')).ok()).toBe(true);
});

for (const [name, viewport] of Object.entries(sizes)) {
  test.describe(name, () => {
    test.use({ viewport });

    if (name === 'iPhone quer') test.beforeEach(({ page }) => addNotch(page));

    test('leads from the first start through the profile to the menu', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByLabel('Name des Kindes')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sicherung wiederherstellen' })).toBeInViewport({ ratio: 1 });
      await expectFits(page);
      await expectTapSize(page.getByRole('button').or(page.getByRole('radio')).or(page.getByRole('textbox')));

      await createFirstChild(page, 'Willi', 'Löwe');
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));

      await page.getByRole('button', { name: 'Willi' }).tap();
      await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Einstellungen' })).toBeVisible();
      await expectFits(page);
      await expectTapSize(page.getByRole('button'));

      await page.getByRole('button', { name: 'Kind wechseln' }).tap();
      await expect(page.getByRole('button', { name: 'Willi' })).toBeVisible();
    });

    test.describe('in Safari', () => {
      test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1' });

      test('the first form says that installing comes first', async ({ page }) => {
        await page.goto('./');
        await expect(page.getByText('zuerst installieren')).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('button', { name: 'Sicherung wiederherstellen' })).toBeInViewport({ ratio: 1 });
        await expectFits(page);
        await expectTapSize(page.getByRole('button').or(page.getByRole('radio')).or(page.getByRole('textbox')));
        await createFirstChild(page, 'Willi');
        await expect(page.getByText('zuerst installieren')).toHaveCount(0);
      });

      test('the installed app does not say so', async ({ page }) => {
        await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
        await page.goto('./');
        await expect(page.getByLabel('Name des Kindes')).toBeVisible();
        await expect(page.getByText('zuerst installieren')).toHaveCount(0);
      });
    });

    test('shows two and three children without scrolling', async ({ page }) => {
      await createFirstChild(page, 'Willi');
      for (const count of [2, 3]) {
        await addChildren(page, [`Mia ${count}`]);
        await page.goto('./');
        await expect(page.locator('.child-card')).toHaveCount(count);
        await expectFits(page);
        await expectTapSize(page.getByRole('button'));
      }
    });

    test('shows the name of the app while the storage has not answered', async ({ page }) => {
      await page.addInitScript(() => {
        IDBFactory.prototype.open = () => Object.setPrototypeOf(new EventTarget(), IDBOpenDBRequest.prototype);
      });
      await page.goto('./');
      await expect(page.getByRole('heading', { name: 'Alphabino' })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('alert')).toBeVisible({ timeout: 8000 });
      await expectFits(page);
    });

    test('copes with long names and many children', async ({ page }) => {
      const long = 'Maximiliane-Alexandrinaa';
      await createFirstChild(page, long);
      await expectFits(page);
      await page.getByRole('button', { name: long }).tap();
      await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
      await expectFits(page);

      await addChildren(page, Array.from({ length: 14 }, (_, i) => `Kind ${i + 1}`));
      await page.getByRole('button', { name: 'Kind wechseln' }).tap();
      const last = page.getByRole('button', { name: 'Kind 14' });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.querySelector('.screen')!.scrollWidth <= innerWidth)).toBe(true);
      await last.tap();
      await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
    });
  });
}

test.describe('child form', () => {
  test('wants a name and trims it', async ({ page }) => {
    await page.goto('./');
    const name = page.getByLabel('Name des Kindes');
    await name.fill('   ');
    await page.getByRole('button', { name: 'Speichern' }).tap();
    await expect(page.getByRole('alert')).toHaveText('Bitte einen Namen eingeben.');
    await expect(name).toBeFocused();
    await name.fill('  Willi ');
    await expect(page.getByRole('alert')).toBeEmpty();
    await page.getByRole('button', { name: 'Speichern' }).tap();
    await expect(page.getByRole('button', { name: 'Willi' })).toHaveText('Willi');
  });

  test('stores the defaults and survives a reload', async ({ page }) => {
    await createFirstChild(page, 'Willi', 'Pinguin');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Willi' }).locator('img')).toHaveAttribute('src', 'pictures/pinguin.svg');
    const stored = await page.evaluate(() => new Promise<{ active: string[] }[]>((resolve) => {
      const request = indexedDB.open('alphabino');
      request.onsuccess = () => {
        const all = request.result.transaction('profiles').objectStore('profiles').getAll();
        all.onsuccess = () => { request.result.close(); resolve(all.result); };
      };
    }));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ name: 'Willi', avatar: 'pinguin', caseMode: 'mixed', standardOverrides: {} });
    expect(stored[0].active).toHaveLength(26);
  });

  test('saves one child on a double tap', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Name des Kindes').fill('Willi');
    await page.getByRole('button', { name: 'Speichern' }).dblclick();
    await expect(page.getByRole('button', { name: 'Willi' })).toHaveCount(1);
  });

  test('says so when saving fails, and keeps what was entered', async ({ page }) => {
    await page.goto('./');
    await page.getByLabel('Name des Kindes').fill('Willi');
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = () => {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await page.getByRole('button', { name: 'Speichern' }).tap();
    await expect(page.getByRole('alert')).toContainText('nicht geklappt');
    await expect(page.getByLabel('Name des Kindes')).toHaveValue('Willi');
    await page.getByRole('button', { name: 'Speichern' }).tap();
    await expect(page.getByRole('button', { name: 'Willi' })).toBeVisible();
  });
});

test('asks the browser to keep the data once there is a child', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { asked: 0 });
    Object.defineProperty(navigator, 'storage', { value: {
      persisted: async () => false,
      persist: async () => { (window as unknown as { asked: number }).asked++; return true; },
    } });
  });
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked);
  await page.goto('./');
  await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  expect(await asked()).toBe(0);
  await createFirstChild(page, 'Willi');
  await expect.poll(asked).toBe(1);
});

test('settings open from the profiles and the menu and lead back', async ({ page }) => {
  await createFirstChild(page, 'Willi');
  await openSettings(page);
  await page.getByRole('button', { name: 'Fertig' }).tap();
  await page.getByRole('button', { name: 'Willi' }).tap();
  await openSettings(page);
  await page.getByRole('button', { name: 'Fertig' }).tap();
  await expect(page.getByRole('button', { name: 'Willi' })).toBeVisible();
});

test('a new screen takes the focus without a visible ring, and the menu has a heading', async ({ page }) => {
  await createFirstChild(page, 'Willi');
  await page.getByRole('button', { name: 'Willi' }).tap();
  await expect(page.getByRole('heading', { name: 'Menü' })).toBeAttached();
  await expect(page.locator('.screen')).toBeFocused();
  expect(await page.locator('.screen').evaluate((node) => getComputedStyle(node).outlineStyle)).toBe('none');
});

test('a tapped mode opens and says its name, uninterrupted by the change', async ({ page }) => {
  // It must not end by itself here: right after it the game says its first letter, which begins with a cancel.
  await fakeVoice(page, 60_000);
  await createFirstChild(page, 'Willi');
  await page.getByRole('button', { name: 'Willi' }).tap();
  await page.getByRole('button', { name: 'Buchstaben lernen' }).tap();
  await expect(page.getByRole('button', { name: 'Zum Menü' })).toBeVisible();
  // The first task is there: now the game would cut it off, if it did.
  await expect(page.getByRole('img', { name: /^Buchstabe / })).toBeVisible();
  const log = await speechLog(page);
  expect(log).toContain('unlock');
  expect(log.at(-1)).toBe('say Buchstaben lernen');
  await page.getByRole('button', { name: 'Zum Menü' }).tap();
  await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
  expect((await speechLog(page)).at(-1)).toBe('cancel');
});

test('a double tap on a child does not start a mode as well', async ({ page }) => {
  await createFirstChild(page, 'Willi');
  const box = (await page.getByRole('button', { name: 'Willi' }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  // The touch screen does not wait, unlike tap(), until the new screen takes taps.
  await page.waitForTimeout(500);
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('button', { name: 'Buchstaben lernen' })).toBeVisible();
});

test.describe('storage trouble', () => {
  test('shows parents a message and a way to try again', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('repaired')) return;
      IDBFactory.prototype.open = () => { throw new DOMException('broken', 'UnknownError'); };
    });
    await page.goto('./');
    await expect(page.getByRole('alert')).toContainText('gespeicherten Daten');
    await expectFits(page);
    await page.evaluate(() => sessionStorage.setItem('repaired', 'yes'));
    await page.getByRole('button', { name: 'Noch einmal versuchen' }).tap();
    await expect(page.getByLabel('Name des Kindes')).toBeVisible();
  });

  test('does not wait for ever for a storage that never answers', async ({ page }) => {
    await page.addInitScript(() => {
      // A real request as far as the library can tell, but without any event.
      IDBFactory.prototype.open = () => Object.setPrototypeOf(new EventTarget(), IDBOpenDBRequest.prototype);
    });
    await page.goto('./');
    await page.waitForTimeout(3000);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Noch einmal versuchen' })).toBeVisible({ timeout: 8000 });
  });
});

test.describe('rotate picture', () => {
  const notice = 'Bitte das Gerät quer halten';

  for (const viewport of [{ width: 390, height: 844 }, { width: 810, height: 1080 }]) {
    test(`covers the app at ${viewport.width} x ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('./');
      const picture = page.getByRole('img', { name: notice });
      await expect(picture).toBeVisible();
      expect(await picture.evaluate((node) => {
        const r = node.getBoundingClientRect();
        return [r.left, r.top, r.width - innerWidth, r.height - innerHeight];
      })).toEqual([0, 0, 0, 0]);
      await expect(page.getByLabel('Name des Kindes')).toBeHidden();
    });
  }

  test('stays away while a keyboard shrinks the window, and keeps the text over a turn', async ({ page }) => {
    await page.setViewportSize(sizes['kleines iPhone quer']);
    await page.goto('./');
    const name = page.getByLabel('Name des Kindes');
    await name.tap();
    await name.fill('Willi');
    await page.setViewportSize({ width: 667, height: 160 });
    await expect(page.getByRole('img', { name: notice })).toBeHidden();
    await expect(name).toBeFocused();
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.getByRole('img', { name: notice })).toBeVisible();
    await page.setViewportSize(sizes['kleines iPhone quer']);
    await expect(name).toHaveValue('Willi');
  });
});
