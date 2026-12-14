import { test, expect } from '@playwright/test';

test('friends is a separate page and navigation preserves the connected table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Add by friend code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your display name').fill('Navigation player');
  await page.getByRole('button', { name: 'Create my room', exact: true }).click();
  await expect(page.getByRole('heading', { name: /At the table/ })).toBeVisible();
  const code = await page.getByRole('button', { name: 'Copy room invite' }).innerText();
  await page.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await page.getByRole('link', { name: 'Add friends', exact: true }).click();
  await expect(page).toHaveURL(/\/friends$/);
  await expect(page.getByRole('heading', { name: 'Friends', exact: true })).toBeVisible();
  await expect(page.getByLabel('Add by friend code')).toBeVisible();
  await expect(page.getByText('Your table is still connected.', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Back to game' }).click();
  await expect(page.getByRole('button', { name: 'Copy room invite' })).toHaveText(code);
  await expect(page.getByRole('button', { name: 'You’re ready · Undo' })).toBeVisible();
  await expect(page.getByLabel('Add by friend code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Player profile', exact: true }).click();
  await page.getByRole('link', { name: /Profile & friends/ }).click();
  await expect(page).toHaveURL(/\/friends$/);
  await page.reload();
  await expect(page.getByLabel('Add by friend code')).toBeVisible();
  await expect(page.getByText('Your table is still connected.', { exact: false })).toBeVisible();
});

test('friends validate requests, persist offline requests, accept, invite, join, and remove on both sides', async ({ browser }) => {
  const a = await browser.newContext(), b = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const host = await a.newPage(); let guest = await b.newPage();
    await host.goto('/'); await guest.goto('/');
    for (const [page, name] of [[host, 'Ada'], [guest, 'Bea']] as const) {
      await page.getByRole('link', { name: 'Add friends', exact: true }).click();
      await expect(page.locator('.friend-code strong')).toHaveText(/^[A-F0-9]{12}$/);
      await page.getByLabel('Friend profile name').fill(name);
      await page.getByRole('button', { name: 'Save name', exact: true }).click();
      await expect(page.getByText('Friend profile updated.')).toBeVisible();
    }
    const code = await guest.locator('.friend-code strong').innerText();
    const ownCode = await host.locator('.friend-code strong').innerText();
    await host.getByLabel('Add by friend code').fill(ownCode);
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(host.getByText('That is your own friend code.')).toBeVisible();
    await host.getByLabel('Add by friend code').fill('INVALID');
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(host.getByText('Friend code not found.')).toBeVisible();
    // Send while the recipient is offline, then restore their browser identity.
    await guest.close();
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(host.getByText('Friend request sent.')).toBeVisible();
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(host.getByText('Your request is already pending.')).toBeVisible();
    guest = await b.newPage(); await guest.goto('/');
    await guest.getByRole('link', { name: 'Add friends', exact: true }).click();
    await guest.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(guest.getByRole('button', { name: 'Accept', exact: true })).toHaveCount(0);
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(guest.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await guest.reload(); await guest.getByRole('link', { name: 'Add friends', exact: true }).click();
    await guest.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(host.locator('.friend-row')).toContainText('Bea');
    await expect(guest.locator('.friend-row')).toContainText('Ada');
    await expect(host.locator('.friend-row')).toHaveCount(1);
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Add friend', exact: true }).click();
    await expect(host.getByText('You are already friends.')).toBeVisible();
    await guest.close();
    await expect(host.locator('.friend-row')).toContainText('Offline');
    await expect(host.getByRole('button', { name: 'Invite to play', exact: true })).toBeDisabled();
    guest = await b.newPage(); await guest.goto('/');
    await expect(host.locator('.friend-row')).toContainText('Online');
    await host.reload(); await expect(host).toHaveURL(/\/friends$/);
    await expect(host.locator('.friend-row')).toContainText('Bea');
    await host.getByRole('button', { name: 'Invite to play', exact: true }).click();
    await expect(guest.getByText('Ada invited you to play.')).toBeVisible();
    await guest.getByRole('button', { name: 'Join game', exact: true }).click();
    await expect(guest.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    await expect(host.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    await guest.reload();
    await expect(guest.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await host.getByRole('link', { name: 'Add friends', exact: true }).click();
    await host.getByRole('button', { name: 'Remove Bea from friends', exact: true }).click();
    await expect(host.locator('.friend-row')).toHaveCount(0);
    await guest.getByRole('link', { name: 'Add friends', exact: true }).click();
    await expect(guest.locator('.friend-row')).toHaveCount(0);
    await guest.reload(); await guest.getByRole('link', { name: 'Add friends', exact: true }).click();
    await expect(guest.locator('.friend-row')).toHaveCount(0);
  } finally { await a.close(); await b.close(); }
});
