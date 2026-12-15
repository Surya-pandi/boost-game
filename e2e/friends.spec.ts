import { test, expect } from '@playwright/test';

test('pasted codes send requests that notify a player at their table and require acceptance', async ({ browser }) => {
  const a = await browser.newContext(), b = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const sender = await a.newPage(), recipient = await b.newPage();
    for (const [page, name] of [[sender, 'Sender'], [recipient, 'Recipient']] as const) {
      await page.goto('/friends');
      await expect(page.locator('.friend-code strong')).toHaveText(/^[A-F0-9]{12}$/);
      await page.getByLabel('Friend profile name').fill(name);
      await page.getByRole('button', { name: 'Save name', exact: true }).click();
      await expect(page.getByText('Friend profile updated.')).toBeVisible();
    }
    const code = await recipient.locator('.friend-code strong').innerText();
    await recipient.getByRole('link', { name: 'Back to game' }).click();
    await recipient.getByRole('button', { name: 'Create a room', exact: true }).click();
    await recipient.getByLabel('Your display name').fill('Recipient');
    await recipient.getByRole('button', { name: 'Create my room', exact: true }).click();
    await expect(recipient.getByRole('heading', { name: /At the table/ })).toBeVisible();
    const roomCode = await recipient.getByRole('button', { name: 'Copy room invite' }).innerText();
    await sender.getByLabel('Add by friend code').evaluate((input, pasted) => {
      const clipboardData = new DataTransfer(); clipboardData.setData('text', `  ${pasted.toLowerCase()}  `);
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, code);
    await expect(sender.getByLabel('Add by friend code')).toHaveValue(code);
    await sender.getByRole('button', { name: 'Send request', exact: true }).click();
    const notification = recipient.getByRole('complementary', { name: 'New friend request' });
    await expect(notification).toContainText('Sender sent you a friend request.');
    await recipient.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => notification.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.top >= 0 && rect.top < 40 && Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2) < 4;
    })).toBe(true);
    await expect(sender.getByRole('region', { name: /My friends/ }).locator('.friend-row')).toHaveCount(0);
    await notification.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(notification).toHaveCount(0);
    await sender.getByLabel('Add by friend code').fill(code);
    await sender.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(notification).toBeVisible();
    await notification.getByRole('button', { name: 'Dismiss friend request notification' }).click();
    await expect(notification).toHaveCount(0);
    await expect(recipient.getByLabel('1 pending friend requests')).toBeVisible();
    await recipient.getByRole('link', { name: /^Add friends/ }).click();
    await expect(recipient.getByRole('region', { name: 'Friend requests', exact: true })).toContainText('Sender');
    await expect(recipient.getByRole('region', { name: /My friends/ }).locator('.friend-row')).toHaveCount(0);
    await recipient.getByRole('link', { name: 'Back to game' }).click();
    await expect(recipient).toHaveURL(/\/$/);
    await expect(notification).toHaveCount(0);
    await recipient.reload();
    await expect(notification).toBeVisible();
    await notification.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(notification).toHaveCount(0);
    await expect(recipient.getByRole('button', { name: 'Copy room invite' })).toHaveText(roomCode);
    await expect(sender.getByRole('region', { name: /My friends/ }).locator('.friend-row')).toContainText('Recipient');
    await recipient.getByRole('link', { name: /^Add friends/ }).click();
    await expect(recipient.getByRole('region', { name: /My friends/ }).locator('.friend-row')).toContainText('Sender');
  } finally { await a.close(); await b.close(); }
});

test('friends is a separate page and navigation preserves the connected table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Add by friend code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your display name').fill('Navigation player');
  await page.getByRole('button', { name: 'Create my room', exact: true }).click();
  await expect(page.getByRole('heading', { name: /At the table/ })).toBeVisible();
  const code = await page.getByRole('button', { name: 'Copy room invite' }).innerText();
  await page.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await page.getByRole('link', { name: /^Add friends/ }).click();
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
      await page.getByRole('link', { name: /^Add friends/ }).click();
      await expect(page.locator('.friend-code strong')).toHaveText(/^[A-F0-9]{12}$/);
      await page.getByLabel('Friend profile name').fill(name);
      await page.getByRole('button', { name: 'Save name', exact: true }).click();
      await expect(page.getByText('Friend profile updated.')).toBeVisible();
    }
    const code = await guest.locator('.friend-code strong').innerText();
    const ownCode = await host.locator('.friend-code strong').innerText();
    await host.getByLabel('Add by friend code').fill(ownCode);
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(host.getByText('That is your own friend code.')).toBeVisible();
    await host.getByLabel('Add by friend code').fill('INVALID');
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(host.getByText('Friend code not found.')).toBeVisible();
    // Send while the recipient is offline, then restore their browser identity.
    await guest.close();
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(host.getByText('Friend request sent.')).toBeVisible();
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(host.getByText('Your request is already pending.')).toBeVisible();
    guest = await b.newPage(); await guest.goto('/');
    await guest.getByRole('button', { name: 'Dismiss friend request notification' }).click();
    await guest.getByRole('link', { name: /^Add friends/ }).click();
    await guest.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(guest.getByRole('button', { name: 'Accept', exact: true })).toHaveCount(0);
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(guest.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
    await guest.reload(); await guest.getByRole('link', { name: /^Add friends/ }).click();
    await guest.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(host.locator('.friend-row')).toContainText('Bea');
    await expect(guest.locator('.friend-row')).toContainText('Ada');
    await expect(host.locator('.friend-row')).toHaveCount(1);
    await host.getByLabel('Add by friend code').fill(code);
    await host.getByRole('button', { name: 'Send request', exact: true }).click();
    await expect(host.getByText('You are already friends.')).toBeVisible();
    await guest.close();
    await expect(host.locator('.friend-row')).toContainText('Offline');
    await expect(host.getByRole('button', { name: 'Invite to play', exact: true })).toBeDisabled();
    guest = await b.newPage(); await guest.goto('/');
    await expect(host.locator('.friend-row')).toContainText('Online');
    await host.reload(); await expect(host).toHaveURL(/\/friends$/);
    await expect(host.locator('.friend-row')).toContainText('Bea');
    await expect(host.getByRole('region', { name: /My friends/ })).toContainText('Bea');
    await host.getByRole('link', { name: 'Back to game' }).click();
    await host.getByRole('button', { name: 'Create a room', exact: true }).click();
    await host.getByLabel('Your display name').fill('Ada');
    await host.getByRole('button', { name: 'Create my room', exact: true }).click();
    await expect(host.getByRole('heading', { name: /At the table/ })).toBeVisible();
    const roomCode = await host.getByRole('button', { name: 'Copy room invite' }).innerText();
    await host.getByRole('link', { name: 'Invite friends', exact: true }).click();
    await expect(host.getByRole('region', { name: /My friends/ })).toContainText('Bea');
    await expect(host.locator('.friends-room-hint')).toContainText(roomCode.trim());
    await host.getByRole('button', { name: 'Invite to play', exact: true }).click();
    await expect(guest.getByText('Ada invited you to play.')).toBeVisible();
    await guest.getByRole('button', { name: 'Join game', exact: true }).click();
    await expect(guest.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    await expect(guest.getByRole('button', { name: 'Copy room invite' })).toHaveText(roomCode);
    await host.getByRole('link', { name: 'Back to game' }).click();
    await expect(host.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    await guest.reload();
    await expect(guest.getByRole('heading', { name: /At the table/ })).toContainText('2/2 friends');
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await host.getByRole('link', { name: /^Add friends/ }).click();
    await host.getByRole('button', { name: 'Remove Bea from friends', exact: true }).click();
    await expect(host.locator('.friend-row')).toHaveCount(0);
    await guest.getByRole('link', { name: /^Add friends/ }).click();
    await expect(guest.locator('.friend-row')).toHaveCount(0);
    await guest.reload(); await guest.getByRole('link', { name: /^Add friends/ }).click();
    await expect(guest.locator('.friend-row')).toHaveCount(0);
  } finally { await a.close(); await b.close(); }
});
