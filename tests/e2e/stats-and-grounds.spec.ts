// The stats page, a rating, the year in review and the grounds wishlist.
// Desktop only: other specs log to the same test user at the same time, so
// this checks what must be there rather than exact totals.

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './sign-in-helper';

test.skip(({ isMobile }) => isMobile, 'desktop only');

// Newcastle v Sunderland: no other spec uses these teams.
async function logMatch(page: Page): Promise<string> {
  const home = await page.request.get('/api/teams/wd-Q18716/home-ground?date=2023-02-12');
  const { groundId } = (await home.json()) as { groundId: string };
  const response = await page.request.post('/api/attendances', {
    data: {
      localDate: '2023-02-12',
      homeTeamId: 'wd-Q18716',
      awayTeamId: 'wd-Q18739',
      groundId,
      groundSource: 'home_ground_history',
      competitionId: 'eng-1',
      status: 'played',
      score: { rt: [3, 0] },
      source: 'manual',
      confirmNearDuplicate: true,
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { attendance: { id: string } }).attendance.id;
}

test('rate a match, then see it in stats, badges, league lists and the year in review', async ({ page }) => {
  await signIn(page);
  const id = await logMatch(page);

  await page.goto(`/matches/${id}`);
  await page.getByTitle('Very good').click(); // the fourth star
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await expect(page.getByRole('img', { name: 'Rated 4 of 5' })).toBeVisible();

  await page.goto('/stats');
  await expect(page.getByRole('region', { name: 'Badges' }).getByRole('listitem', { name: 'First match, earned' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Leagues' }).getByText('Premier League').first()).toBeVisible();
  // The table shows the 10 most-seen teams. Other specs log to the same user, so
  // Newcastle may be further down, behind "All N teams".
  const teams = page.getByRole('region', { name: 'Teams seen' });
  const more = teams.getByText(/^All \d+ teams$/);
  if (await more.isVisible()) await more.click();
  await expect(teams.getByRole('rowheader', { name: 'Newcastle United' })).toBeVisible();

  await page.getByRole('link', { name: '2023', exact: true }).click();
  await expect(page.getByRole('heading', { name: '2023 in review' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'New grounds' })).toBeVisible();
});

test('add a ground to the wishlist and remove it', async ({ page }) => {
  await signIn(page);
  await page.goto('/grounds');
  await page.getByLabel('Add a ground to your wishlist').fill('anfield');
  await page.getByRole('list', { name: 'Add a ground to your wishlist results' }).getByRole('button', { name: /^Anfield/ }).click();
  await expect(page.getByRole('status')).toHaveText('Added Anfield.');
  const wishlist = page.getByRole('list', { name: 'Wishlist' });
  await expect(wishlist.getByText('Anfield', { exact: true })).toBeVisible();

  await wishlist.getByRole('listitem').filter({ hasText: 'Anfield' }).getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('status')).toHaveText('Removed Anfield.');
  await expect(wishlist.getByText('Anfield', { exact: true })).toHaveCount(0);
});

test('the overview shows the home club and city the user sets, not ones guessed from the log', async ({ page }) => {
  await signIn(page);
  await page.goto('/settings');
  const form = page.getByRole('region', { name: 'Home club and city' });
  // Clear whatever an earlier run left.
  const change = form.getByRole('button', { name: 'Change home club' });
  if (await change.isVisible()) await change.click();
  await form.getByLabel('Home city').fill('');
  await form.getByRole('button', { name: 'Save home club and city' }).click();
  await expect(form.getByText('Home club and city saved.')).toBeVisible();

  await page.goto('/overview');
  const profile = page.getByRole('region', { name: 'Profile' });
  await expect(profile.getByRole('link', { name: '+ Set your home club and city' })).toBeVisible();
  await expect(profile.getByTitle('Home club')).toHaveCount(0);

  await page.goto('/settings');
  await form.getByLabel('Home club').fill('newcastle');
  await form.getByRole('list', { name: 'Home club results' }).getByRole('button', { name: /^Newcastle United/ }).click();
  await form.getByLabel('Home city').fill('Newcastle upon Tyne');
  await form.getByRole('button', { name: 'Save home club and city' }).click();
  await expect(form.getByText('Home club and city saved.')).toBeVisible();

  await page.goto('/overview');
  await expect(profile.getByTitle('Home club')).toHaveText('⚽ Newcastle United');
  await expect(profile.getByTitle('Home city')).toHaveText('📍 Newcastle upon Tyne');

  // The home club's fixtures, from the mock provider (which invents a home game against Arsenal).
  const fixtures = page.getByRole('region', { name: 'Next fixtures' });
  await expect(fixtures.getByRole('heading', { name: 'Newcastle United: next fixtures' })).toBeVisible();
  await expect(fixtures.getByText('Newcastle United v Arsenal')).toBeVisible();

  // A home match makes the visiting club show on the grounds page.
  const home = await page.request.get('/api/teams/wd-Q18716/home-ground?date=2022-08-06');
  const { groundId } = (await home.json()) as { groundId: string };
  const logged = await page.request.post('/api/attendances', {
    data: {
      localDate: '2022-08-06',
      homeTeamId: 'wd-Q18716',
      awayTeamId: 'wd-Q18739',
      groundId,
      groundSource: 'home_ground_history',
      status: 'played',
      score: { rt: [2, 0] },
      source: 'manual',
      confirmNearDuplicate: true,
    },
  });
  expect(logged.status()).toBe(201);
  await page.goto('/grounds');
  const visitors = page.getByRole('region', { name: 'Visitors' });
  await expect(visitors.getByRole('heading', { name: 'Visitors to Newcastle United' })).toBeVisible();
  await expect(visitors.getByRole('rowheader', { name: 'Sunderland' })).toBeVisible();
});
