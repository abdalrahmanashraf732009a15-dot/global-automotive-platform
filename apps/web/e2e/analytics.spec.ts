import { expect, test, type Page, type Request } from '@playwright/test';

/**
 * Phase K e2e: the measurement has to work on the path a real visitor takes.
 *
 * This spec drives the built app in a real browser and reads the actual requests the
 * collector sends: through the Next route handler, to the API, into PostgreSQL. Nothing
 * is mocked and no unit is called directly, because a passing unit test on a collector
 * that never reaches the API would prove nothing about production.
 *
 * It also fails if the page makes any request to a third-party origin, which is the
 * "no external tracker" rule made executable, and if the text a visitor typed into the
 * search box appears anywhere in what was sent.
 */

type SentEvent = {
  name: string;
  eventId: string;
  occurredAt: string;
  locale: string;
  route: string;
  sessionId: string;
  props: Record<string, unknown>;
};

type Sent = { url: string; raw: string; events: SentEvent[] };

const ALLOWED_EVENT_KEYS = [
  'eventId',
  'locale',
  'name',
  'occurredAt',
  'props',
  'route',
  'sessionId',
];
const PII_KEYS = [
  'query',
  'email',
  'password',
  'ip',
  'userAgent',
  'user_agent',
  'referrer',
  'name',
];
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test';
const ADMIN_PASSWORD = process.env.SEED_TEST_PASSWORD ?? '';
/** A word only a search box would carry. It must never appear in a request body. */
const SEARCH_TEXT = 'toyota';

function watch(page: Page) {
  const sent: Sent[] = [];
  const statuses: number[] = [];
  const thirdParty: string[] = [];

  page.on('request', (req: Request) => {
    const requestUrl = req.url();
    // blob: and data: are created by this page (the studio's generated textures), not
    // a third party.
    if (requestUrl.startsWith('blob:') || requestUrl.startsWith('data:')) return;
    const url = new URL(requestUrl);
    const own = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (!own) thirdParty.push(requestUrl);
    if (url.pathname !== '/api/analytics/events') return;
    const raw = req.postData() ?? '';
    try {
      sent.push({
        url: requestUrl,
        raw,
        events: (JSON.parse(raw) as { events: SentEvent[] }).events,
      });
    } catch {
      sent.push({ url: requestUrl, raw, events: [] });
    }
  });
  page.on('response', (res) => {
    if (new URL(res.url()).pathname === '/api/analytics/events') statuses.push(res.status());
  });

  return { sent, statuses, thirdParty };
}

const events = (sent: Sent[]) => sent.flatMap((s) => s.events);
const named = (sent: Sent[], name: string) => events(sent).filter((e) => e.name === name);

test.describe('Phase K measurement on the production path', () => {
  test('catalogue, search, filter, vehicle page and studio each report one event, with no personal data', async ({
    page,
  }) => {
    const { sent, statuses, thirdParty } = watch(page);

    // 1. Catalogue page.
    await page.goto('/ar/cars');
    await expect(page.locator('h1')).toBeVisible();
    await expect.poll(() => named(sent, 'catalog_view').length, { timeout: 20_000 }).toBe(1);
    const catalog = named(sent, 'catalog_view')[0];
    expect(catalog.route).toBe('/ar/cars');
    expect(typeof catalog.props.result_count).toBe('number');
    expect(catalog.props.filtered).toBe(false);

    // 2. A vehicle page, from the catalogue list. The card is a real link, so this is
    //    the same navigation a visitor makes.
    await page.locator('a.card').first().click();
    await expect.poll(() => named(sent, 'vehicle_view').length, { timeout: 20_000 }).toBe(1);
    const view = named(sent, 'vehicle_view')[0];
    expect(view.route).toMatch(/^\/ar\/cars\/\[id\]$/);
    expect(String(view.props.vehicle_id)).toMatch(/^[0-9a-f-]{36}$/);

    // 3. A search, through the catalogue's own form: the page reloads with ?q= and the
    //    collector reports the length and the result count, never the word.
    await page.goto('/ar/cars');
    await page.locator('#q').fill(SEARCH_TEXT);
    await page.locator('form[role="search"]').getByRole('button').first().click();
    await page.waitForURL(`**/ar/cars?**q=${SEARCH_TEXT}**`, { timeout: 20_000 });
    await expect.poll(() => named(sent, 'search_performed').length, { timeout: 20_000 }).toBe(1);
    const search = named(sent, 'search_performed')[0];
    expect(search.props.query_length).toBe(SEARCH_TEXT.length);
    expect(search.props.surface).toBe('catalogue');
    expect(typeof search.props.result_count).toBe('number');
    expect(search.props).not.toHaveProperty('query');

    // 4. A filter, through the same form. The search box is cleared first so the
    //    filtered list is not empty and the filter is what changed the results.
    const select = page.locator('#make');
    const makeValue = await select.locator('option').nth(1).getAttribute('value');
    await page.locator('#q').fill('');
    await select.selectOption(makeValue ?? '');
    await page.locator('form[role="search"]').getByRole('button').first().click();
    await page.waitForURL(`**make=${makeValue}**`, { timeout: 20_000 });
    const makeFilter = () => named(sent, 'filter_applied').find((e) => e.props.filter === 'make');
    await expect.poll(() => Boolean(makeFilter()), { timeout: 20_000 }).toBe(true);
    expect(String(makeFilter()?.props.value)).toBe(String(makeValue).toLowerCase());
    // The form always submits its sort field with the default value; that is not a filter
    // the visitor chose, so it must not be reported as one.
    expect(
      named(sent, 'filter_applied').some(
        (e) => e.props.filter === 'sort' && e.props.value === 'relevance',
      ),
    ).toBe(false);

    // 5. The studio: pressing launch is what starts the heavy 3D chunk.
    await page.goto('/ar/studio');
    const launch = page.locator('section').getByRole('button').first();
    await expect(launch).toBeVisible({ timeout: 30_000 });
    await launch.click();
    await expect.poll(() => named(sent, 'studio_start').length, { timeout: 20_000 }).toBe(1);
    expect(typeof named(sent, 'studio_start')[0].props.webgl).toBe('boolean');

    // The API accepted every batch the browser sent: this is the real route handler
    // talking to the real API, not an intercepted request.
    await expect.poll(() => statuses.length, { timeout: 20_000 }).toBeGreaterThan(0);
    expect(statuses.every((s) => s === 202)).toBe(true);

    // Nothing about a person, and no free text anywhere in what was sent.
    const all = events(sent);
    expect(all.length).toBeGreaterThanOrEqual(5);
    for (const event of all) {
      expect(Object.keys(event).sort()).toEqual(ALLOWED_EVENT_KEYS);
      expect(event.sessionId).toMatch(/^[0-9a-f-]{36}$/);
      expect(event.route.startsWith('/')).toBe(true);
      expect(event.route).not.toContain('?');
      expect(event.occurredAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      for (const key of Object.keys(event.props)) expect(PII_KEYS).not.toContain(key);
    }
    // The search word a visitor typed never appears in a request body.
    for (const batch of sent) expect(batch.raw.toLowerCase()).not.toContain(SEARCH_TEXT);

    // No third-party request was made by any of these pages.
    expect(thirdParty).toEqual([]);
  });

  test('a sign-in is reported as an outcome only', async ({ page }) => {
    test.skip(
      !ADMIN_PASSWORD,
      'SEED_TEST_PASSWORD is not set, so there is no account to sign in with',
    );
    const { sent } = watch(page);
    await page.goto('/ar/login');
    await page.locator('form[data-hydrated="true"]').waitFor({ timeout: 15_000 });
    await page.getByLabel('البريد الإلكتروني').fill(ADMIN_EMAIL);
    await page.getByLabel('كلمة المرور').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
    await page.waitForURL('**/ar/admin**', { timeout: 30_000 });

    await expect.poll(() => named(sent, 'auth_event').length, { timeout: 15_000 }).toBe(1);
    const auth = named(sent, 'auth_event')[0];
    expect(auth.props).toEqual({ action: 'login', result: 'success' });
    expect(JSON.stringify(auth)).not.toContain(ADMIN_EMAIL);
  });
});
