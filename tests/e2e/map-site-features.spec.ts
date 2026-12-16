// Spreadsheet import, ground lists, journey lines, the matchday calendar and
// the share card. Desktop only: other specs log to the same test user at the
// same time, so each test uses teams and names no other spec touches.

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './sign-in-helper';

test.skip(({ isMobile }) => isMobile, 'desktop only');

async function logMatch(page: Page, localDate: string, homeTeamId: string, awayTeamId: string) {
  const home = await page.request.get(`/api/teams/${homeTeamId}/home-ground?date=${localDate}`);
  const { groundId } = (await home.json()) as { groundId: string };
  const response = await page.request.post('/api/attendances', {
    data: { localDate, homeTeamId, awayTeamId, groundId, groundSource: 'home_ground_history', status: 'played', score: { rt: [1, 0] }, source: 'manual', confirmNearDuplicate: true },
  });
  expect([201, 409]).toContain(response.status()); // 409: already logged by an earlier run, which is fine here
}

test('import matches pasted from a spreadsheet, then undo the import', async ({ page }) => {
  await signIn(page);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Import from a spreadsheet' }).click();
  await expect(page.getByRole('heading', { name: 'Import from a spreadsheet' })).toBeVisible();

  await page
    .getByLabel('Rows from your spreadsheet')
    .fill(['Date\tHome\tAway\tScore', '04/10/2015\tEverton\tLiverpool\t1-1', '21/11/2015\tAston Villa\tChelsea\t0-4', 'soon\tA\tB'].join('\n'));
  await page.getByRole('button', { name: 'Read rows' }).click();
  await expect(page.getByText('Read 2 matches; 1 line skipped.')).toBeVisible();
  await expect(page.getByText('Every team name matched a team.')).toBeVisible();
  const preview = page.getByRole('region', { name: 'Preview' });
  await expect(preview.getByRole('cell', { name: 'Everton v Liverpool' })).toBeVisible();

  await page.getByRole('button', { name: 'Import 2 matches' }).click();
  await expect(page.getByRole('status')).toHaveText('Imported 2 matches.');
  await page.getByRole('button', { name: 'Undo import' }).click();
  await expect(page.getByRole('status')).toHaveText('Undone: 2 matches removed.');
});

test('make a ground list, add a ground to it, and delete it', async ({ page }) => {
  await signIn(page);
  await page.goto('/grounds');
  const lists = page.getByRole('region', { name: 'Your lists' });
  await lists.getByLabel('List name').fill('E2E away days');
  await lists.getByRole('button', { name: 'Make list' }).click();
  await expect(lists.getByText('Made “E2E away days”.')).toBeVisible();

  const card = lists.getByRole('listitem', { name: 'E2E away days' });
  await card.getByText('Grounds and settings').click();
  await card.getByLabel('Add a ground to E2E away days').fill('anfield');
  await card.getByRole('list', { name: 'Add a ground to E2E away days results' }).getByRole('button', { name: /^Anfield/ }).click();
  await expect(lists.getByText('Added Anfield to “E2E away days”.')).toBeVisible();
  await expect(card.getByText(/^[01] of 1$/)).toBeVisible(); // 1 if another spec has logged a match there

  page.once('dialog', (dialog) => void dialog.accept());
  await card.getByRole('button', { name: 'Delete list' }).click();
  await expect(lists.getByText('Deleted “E2E away days”.')).toBeVisible();
  await expect(lists.getByRole('listitem', { name: 'E2E away days' })).toHaveCount(0);
});

test('with a home location, the grounds map can draw a line from home to each ground', async ({ page }) => {
  await signIn(page);
  await logMatch(page, '2012-03-10', 'wd-Q1128631', 'wd-Q9616'); // Leeds United v Chelsea
  await page.goto('/settings');
  const home = page.getByRole('region', { name: 'Home location' });
  await home.getByLabel('Latitude').fill('51.51');
  await home.getByLabel('Longitude').fill('-0.13');
  await home.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(home.getByText('Home location saved.')).toBeVisible();

  await page.goto('/grounds');
  const toggle = page.getByRole('checkbox', { name: 'Lines from home' });
  await expect(toggle).toBeChecked();
  // click, not uncheck(): while the map starts up the browser can be busy for a
  // moment, and uncheck() gives up if the box hasn't changed straight away.
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Map of grounds' })).toBeVisible();
});

test('the stats page shows the matchday calendar and saves a share card', async ({ page }) => {
  await signIn(page);
  await logMatch(page, '2013-05-19', 'wd-Q5794', 'wd-Q9616'); // Everton v Chelsea
  await page.goto('/stats');
  const matchdays = page.getByRole('region', { name: 'Matchdays' });
  await expect(matchdays.getByRole('img', { name: /^Matchdays in \d{4}: / })).toBeVisible();
  await expect(matchdays.getByText('Longest streak')).toBeVisible();

  const share = page.getByRole('region', { name: 'Share your totals' });
  await expect(share.getByRole('img', { name: /^Share card: .+, All time/ })).toBeVisible();
  const download = page.waitForEvent('download');
  await share.getByRole('button', { name: 'Save picture' }).click();
  expect((await download).suggestedFilename()).toBe('hoplog-all-time-square.png');
  await share.getByRole('button', { name: 'Story' }).click();
  await expect(share.getByRole('button', { name: 'Story' })).toHaveAttribute('aria-pressed', 'true');
});

test('the grounds map explorer filters by year and country and plays the timeline', async ({ page }) => {
  await signIn(page);
  await logMatch(page, '2011-04-16', 'wd-Q8682', 'wd-Q7156'); // Real Madrid v Barcelona: no other spec logs Spain in 2011

  await page.goto('/grounds');
  const explorer = page.getByRole('region', { name: 'Map explorer' });
  const facts = explorer.locator('dl[aria-label="Journey facts"]');
  const fact = (label: string) =>
    facts.locator('> div').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').first();
  await expect(facts).toBeVisible();
  await expect(explorer.getByRole('region', { name: 'Map of grounds' })).toBeVisible();

  await explorer.getByLabel('Year').selectOption('2011');
  await explorer.getByLabel('Country').selectOption('ES');
  await expect(explorer.getByText('In 2011 · Spain')).toBeVisible();
  await expect(fact('Grounds')).toHaveText('1');
  await expect(fact('Matches')).toHaveText('1');
  await expect(fact('Country')).toHaveText('1');
  // A year filter replaces the timeline.
  await expect(explorer.getByRole('button', { name: /^Play / })).toHaveCount(0);

  await explorer.getByRole('button', { name: 'Reset filters' }).click();
  await expect(explorer.getByText('All years · all countries')).toBeVisible();

  const play = explorer.getByRole('button', { name: /^Play \d{4} to \d{4}$/ });
  await play.click();
  await expect(explorer.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(explorer.getByText(/^Up to \d{4} · all countries$/)).toBeVisible();
  await explorer.getByRole('button', { name: 'Pause' }).click();
  await expect(play).toBeVisible();

  await expect(explorer.getByRole('checkbox', { name: 'Visited countries' })).toBeChecked();
  await expect(explorer.getByRole('list', { name: 'Map key' })).toContainText('Country visited');
});
