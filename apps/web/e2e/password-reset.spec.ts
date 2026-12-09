import { expect, test } from '@playwright/test';

/**
 * The two password-reset pages (owner decision, 2026-12-08). These are page-level checks:
 * the flow itself, including expiry and reuse, is covered by apps/api/test/password-reset.spec.ts.
 * What matters here is that the pages render in both languages, that the form is hydrated
 * before it can be submitted, and that the request page says the same thing for an address
 * with an account and one without.
 */
test.describe('password reset pages', () => {
  test('the request page is Arabic and RTL, and answers the same for an address with no account', async ({
    page,
  }) => {
    await page.goto('/ar/forgot-password');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('h1')).toHaveText('نسيت كلمة المرور؟');
    await page.locator('form[data-hydrated="true"]').waitFor();
    await page.fill('input[type=email]', 'e2e-nobody@example.test');
    await page.click('button[type=submit]');
    await expect(page.locator('.gap-alert[data-tone="info"]')).toContainText(
      'لو البريد ده عليه حساب',
    );
  });

  test('the request page speaks English on the English route', async ({ page }) => {
    await page.goto('/en/forgot-password');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('h1')).toHaveText('Forgot your password?');
  });

  test('a reset link with no token says the link is incomplete', async ({ page }) => {
    await page.goto('/ar/reset-password');
    await expect(page.locator('.gap-alert[data-tone="error"]')).toContainText('الرابط ناقص');
  });

  test('an invalid token is refused with one message, and the password is not accepted', async ({
    page,
  }) => {
    await page.goto(`/ar/reset-password?token=${'x'.repeat(43)}`);
    await page.locator('form[data-hydrated="true"]').waitFor();
    await page.fill('input[autocomplete="new-password"] >> nth=0', 'e2e-password-0001');
    await page.fill('input[autocomplete="new-password"] >> nth=1', 'e2e-password-0001');
    await page.click('button[type=submit]');
    await expect(page.locator('.gap-alert[data-tone="error"]')).toContainText(
      'الرابط ده مش صالح أو انتهت صلاحيته',
    );
  });

  test('the two password fields must match before anything is sent', async ({ page }) => {
    await page.goto(`/ar/reset-password?token=${'y'.repeat(43)}`);
    await page.locator('form[data-hydrated="true"]').waitFor();
    await page.fill('input[autocomplete="new-password"] >> nth=0', 'e2e-password-0001');
    await page.fill('input[autocomplete="new-password"] >> nth=1', 'e2e-password-0002');
    await page.click('button[type=submit]');
    await expect(page.locator('.gap-alert[data-tone="error"]')).toContainText(
      'كلمتا المرور مش متطابقتين',
    );
  });
});
