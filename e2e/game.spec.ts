import { test, expect } from '@playwright/test';
test('two independent browsers create, join, fold, exchange, and reject an invalid BOOST', async ({browser}) => {
  const a=await browser.newContext(),b=await browser.newContext({viewport:{width:390,height:844}});const host=await a.newPage(),guest=await b.newPage();
  await host.goto('/');await host.getByRole('button',{name:'Create a room',exact:true}).click();
  await host.getByLabel('Your display name').fill('Ada');
  await expect(host.getByRole('button',{name:'Create my room'})).toBeEnabled();await host.getByRole('button',{name:'Create my room'}).click();
  await expect(host.getByRole('heading',{name:'Gather your people.'})).toBeVisible();
  const code=(await host.getByRole('button',{name:'Copy room invite'}).innerText()).trim();
  await guest.goto('/');await guest.getByRole('button',{name:'Join a room',exact:true}).click();await guest.getByLabel('Your display name').fill('Bea');await guest.getByLabel('Room code').fill(code);
  await expect(guest.getByRole('button',{name:'Join the table'})).toBeEnabled();await guest.getByRole('button',{name:'Join the table'}).click();
  await expect(host.getByText('Bea',{exact:true})).toBeVisible();
  await host.getByRole('button',{name:'I’m ready'}).click();await guest.getByRole('button',{name:'I’m ready'}).click();await host.getByRole('button',{name:'Let’s play'}).click();
  for(let i=0;i<4;i++){await host.getByLabel(`Card ${i+1} name`).fill(`Host ${i}`);await guest.getByLabel(`Card ${i+1} name`).fill(`Guest ${i}`);}
  await host.getByRole('button',{name:'Fold my cards'}).click();await guest.getByRole('button',{name:'Fold my cards'}).click();
  await expect(host.getByRole('heading',{name:'Keep your cool.'})).toBeVisible({timeout:12000});
  await expect(host.getByText(/No name occurs four times/)).toBeVisible();
  await host.getByRole('button',{name:'BOOST!',exact:true}).click();await expect(host.locator('.error-toast')).toContainText('Not quite!');
  const hostCards=host.locator('.hand-card'),guestCards=guest.locator('.hand-card');
  await expect(hostCards).toHaveCount(4);await expect(guestCards).toHaveCount(4);
  expect(await guest.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await guest.screenshot({path:'test-results/mobile-game.png',fullPage:true});
  await hostCards.first().click();await guestCards.first().click();await host.getByRole('button',{name:'Confirm pass'}).click();await guest.getByRole('button',{name:'Confirm pass'}).click();
  await expect(host.locator('.round-label strong')).toHaveText('02');
  await host.reload();await expect(host.getByRole('heading',{name:'Keep your cool.'})).toBeVisible();await expect(host.locator('.hand-card')).toHaveCount(4);
  await guest.getByRole('button',{name:'Leave',exact:true}).click();await expect(host.getByRole('heading',{name:'Gather your people.'})).toBeVisible();
  await a.close();await b.close();
});
test('a valid four-card hand wins and the host can replay', async ({browser}) => {
  const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
  const [host,guest]=await Promise.all(contexts.map(c=>c.newPage()));
  await host.goto('/');await host.getByRole('button',{name:'Create a room',exact:true}).click();await host.getByLabel('Your display name').fill('Mango fan');
  await expect(host.getByRole('button',{name:'Create my room'})).toBeEnabled();await host.getByRole('button',{name:'Create my room'}).click();
  const code=(await host.getByRole('button',{name:'Copy room invite'}).innerText()).trim();
  await guest.goto(`/?room=${code}`);await guest.getByLabel('Your display name').fill('Mango rival');
  await expect(guest.getByRole('button',{name:'Join the table'})).toBeEnabled();await guest.getByRole('button',{name:'Join the table'}).click();
  await host.getByRole('button',{name:'I’m ready'}).click();await guest.getByRole('button',{name:'I’m ready'}).click();await host.getByRole('button',{name:'Let’s play'}).click();
  for(const p of [host,guest]){for(let i=1;i<=4;i++)await p.getByLabel(`Card ${i} name`).fill('Mango');await p.getByRole('button',{name:'Fold my cards'}).click();}
  await expect(host.getByRole('button',{name:'BOOST!',exact:true})).toBeVisible({timeout:12000});await host.getByRole('button',{name:'BOOST!',exact:true}).click();
  await expect(host.getByRole('heading',{name:'Mango fan takes the table.'})).toBeVisible();await expect(guest.getByRole('heading',{name:'Mango fan takes the table.'})).toBeVisible();
  await expect(host.locator('.winning-cards .paper')).toHaveCount(4);
  await host.getByRole('button',{name:'Play again',exact:true}).click();await expect(guest.getByRole('heading',{name:'Gather your people.'})).toBeVisible();
  await Promise.all(contexts.map(c=>c.close()));
});
test('mobile layout stays within viewport and dialogs support keyboard dismissal', async ({page}) => {
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await expect(page.getByRole('heading',{name:'A little paper. A lot of chaos.'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/mobile-home.png',fullPage:true});
  await page.getByRole('button',{name:'How to play',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'test-results/desktop-home.png',fullPage:true});
});
