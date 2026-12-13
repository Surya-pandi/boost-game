import { test, expect } from '@playwright/test';

test('install fallback is accessible and installed apps hide the button', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Install BOOST/ }).click();
  await expect(page.getByRole('dialog', { name: 'Add it to your apps.' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByRole('button', { name: /Install BOOST/ })).toHaveCount(0);
});

test('install button invokes the captured prompt once and allows dismissal', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Install BOOST/ }).waitFor();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: async () => { document.body.dataset.promptCalls = String(Number(document.body.dataset.promptCalls || 0) + 1); },
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: /Install BOOST/ }).click();
  await expect(page.locator('body')).toHaveAttribute('data-prompt-calls', '1');
  await expect(page.getByRole('button', { name: /Install BOOST/ })).toBeEnabled();
  await page.getByRole('button', { name: /Install BOOST/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-prompt-calls', '1');
});

test('manifest icons are served and offline navigation has a fallback', async ({ page, request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await request.get('/apple-touch-icon.png')).ok()).toBe(true);
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.context().setOffline(true);
  await page.goto('/offline-check');
  await expect(page.locator('body')).toContainText(/offline|connection|internet/i);
  await page.context().setOffline(false);
});
