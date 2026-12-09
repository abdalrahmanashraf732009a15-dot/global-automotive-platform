import { expect, test, type Page } from '@playwright/test';

/**
 * Brief section 7: #127 and #128 reviewed separately, then tested together.
 *
 * #127 stops the studio from creating a WebGL context before the visitor asks for one, and
 * #128 makes the quality control change the drawing buffer on a DPR 1 screen. Each has its
 * own spec; neither answers the question the brief asks, which is what the two do on one
 * tree: does pressing launch create exactly one context, does the quality control then move
 * the resolution of that context, and does a refused context still end at the honest line
 * with no canvas behind it.
 *
 * The context count is taken from the browser's own `HTMLCanvasElement.getContext`, not from
 * a state variable: a second context created by a probe, a second canvas or a leaked renderer
 * would show up here and nowhere else.
 */

declare global {
  interface Window {
    __studio?: Record<string, number | string>;
    __ctx?: { type: string; created: boolean; canvas?: string }[];
  }
}

/** Counts every WebGL context the page asks for, and whether the browser gave one. */
async function countContexts(page: Page) {
  await page.addInitScript(() => {
    window.__ctx = [];
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      const result = (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
      if (typeof type === 'string' && type.toLowerCase().includes('webgl')) {
        const el = this as HTMLCanvasElement;
        // which canvas asked: a second context on the same canvas and a second canvas are
        // different defects, so the count says which
        if (!el.dataset.probe) el.dataset.probe = `c${(window.__ctx?.length ?? 0) + 1}`;
        window.__ctx?.push({ type, created: !!result, canvas: el.dataset.probe });
      }
      return result;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
}

async function openViewer(page: Page, locale = 'en') {
  await page.goto(`/${locale}/studio`);
  const launch = page.locator('section').getByRole('button').first();
  await expect(launch).toBeVisible({ timeout: 30_000 });
  await launch.click();
  await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });
}

test.describe('launch and the one context', () => {
  test('at rest no WebGL context exists, and pressing launch leaves exactly one live one', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    await countContexts(page);
    await page.goto('/en/studio');
    const launch = page.locator('section').getByRole('button').first();
    await expect(launch).toBeVisible({ timeout: 30_000 });

    // #127's promise: the capability check reads the API and creates nothing.
    expect(await page.evaluate(() => window.__ctx ?? [])).toEqual([]);
    await expect(page.locator('canvas')).toHaveCount(0);

    await launch.click();
    await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });

    const measured = await page.evaluate(() => {
      const calls = window.__ctx ?? [];
      const live = calls.filter((c) => {
        const el = document.querySelector(`canvas[data-probe="${c.canvas}"]`);
        return !!el;
      });
      return {
        canvases: document.querySelectorAll('canvas').length,
        calls,
        live: live.length,
      };
    });
    // One canvas on the page, and one WebGL context on it. A second renderer left mounted,
    // or a viewer that re-mounted without tearing the first one down, shows up here.
    expect(measured.canvases).toBe(1);
    expect(measured.live).toBe(1);

    // The probes that run before the renderer each open a context on a canvas they then drop
    // (StudioLaunch's check, then the viewer's own). Those are not asserted as a number: they
    // are recorded, so a change in them is visible in the report rather than invisible.
    const summary = `${measured.calls.length} WebGL contexts created, ${measured.live} on a canvas still in the page`;
    testInfo.annotations.push({ type: 'webgl-contexts', description: summary });
    // printed so the number lands in the CI log beside the run, not only in the report
    console.log(`studio launch: ${summary}`);
    expect(measured.calls.length).toBeGreaterThanOrEqual(1);
  });
});

test.describe('quality after launch', () => {
  test('the quality control moves the drawing buffer of the launched canvas', async ({ page }) => {
    test.setTimeout(120_000);
    await openViewer(page);
    const box = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? { w: c.clientWidth, h: c.clientHeight } : null;
    });
    expect(box).not.toBeNull();
    const ladder: [string, number][] = [
      ['low', 1],
      ['medium', 1.5],
      ['high', 2],
    ];
    for (const [level, multiple] of ladder) {
      await page.locator('select').nth(4).selectOption(level);
      const want = {
        w: Math.round((box as { w: number }).w * multiple),
        h: Math.round((box as { h: number }).h * multiple),
      };
      await page.waitForFunction(
        (target) => {
          const c = document.querySelector('canvas');
          return !!c && Math.abs(c.width - target.w) <= 2 && Math.abs(c.height - target.h) <= 2;
        },
        want,
        { timeout: 30_000 },
      );
      const got = await page.evaluate(() => {
        const c = document.querySelector('canvas');
        return c ? { w: c.width, h: c.height } : null;
      });
      // the backing store follows the canvas box at every level, not only the shadows
      expect(Math.abs((got?.w ?? 0) - want.w)).toBeLessThanOrEqual(2);
      expect(Math.abs((got?.h ?? 0) - want.h)).toBeLessThanOrEqual(2);
    }
  });
});

test.describe('refused context after launch', () => {
  test('a browser that refuses the context shows the line and leaves no canvas', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (typeof type === 'string' && type.toLowerCase().includes('webgl')) return null;
        return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    for (const locale of ['en', 'ar'] as const) {
      await page.goto(`/${locale}/studio`);
      const launch = page.locator('section').getByRole('button').first();
      await expect(launch).toBeVisible({ timeout: 30_000 });
      await launch.click();
      await expect(page.getByTestId('studio-launch-webgl-fallback')).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.locator('canvas')).toHaveCount(0);
      expect(await page.evaluate(() => typeof window.__studio)).toBe('undefined');
    }
  });
});

test.describe('the badge and the licence', () => {
  test('the preview badge and the model licence are readable in both locales', async ({ page }) => {
    for (const locale of ['en', 'ar'] as const) {
      await page.goto(`/${locale}/studio`);
      // the badge: this is a generic test model, not a production car
      const badge = page.locator('[data-placeholder="true"]');
      await expect(badge).toBeVisible({ timeout: 30_000 });
      await expect(badge).toContainText(locale === 'ar' ? /نموذج/ : /PLACEHOLDER/i);

      // the licence: name, author, licence and where it came from, inside the studio page
      const licence = page.locator('[data-model-licence]');
      await expect(licence).toBeVisible();
      await expect(licence).toContainText(locale === 'ar' ? /ترخيص/ : /licence/i);
      await expect(licence).toContainText('mk2design');
      await expect(licence).toContainText('CC-BY-4.0');
      await expect(licence.locator('a[rel~="license"]').first()).toHaveAttribute(
        'href',
        /creativecommons\.org/,
      );
      // the source link, told apart from the licence link by where it goes
      await expect(licence.locator('a[href*="sketchfab.com"]').first()).toBeVisible();
    }
  });
});
