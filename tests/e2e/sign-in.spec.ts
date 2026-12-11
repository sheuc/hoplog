import { expect, test } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD } from './credentials';

test('the sign-in page offers GitHub', async ({ page }) => {
  await page.goto('/signin');
  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
});

test('a refused sign-up explains that the site is closed and links to the demo', async ({ page }) => {
  await page.goto('/signin?error=unable_to_create_user');
  // Next.js adds its own role=alert route announcer, so pick ours by text.
  await expect(page.getByRole('alert').filter({ hasText: 'isn’t open for sign-ups' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Try the demo' })).toHaveAttribute('href', '/demo');
});

test('the test user can sign in and gets a session', async ({ page }) => {
  await page.goto('/signin');
  const form = page.getByRole('form', { name: 'Test sign-in' });
  await form.getByPlaceholder('Email').fill(E2E_EMAIL);
  await form.getByPlaceholder('Password').fill(E2E_PASSWORD);
  await form.getByRole('button', { name: 'Sign in with password' }).click();
  await page.waitForURL('**/log');

  const session = await page.request.get('/api/auth/get-session');
  expect((await session.json())?.user?.email).toBe(E2E_EMAIL);
});

test('a wrong password is refused', async ({ page }) => {
  await page.goto('/signin');
  const form = page.getByRole('form', { name: 'Test sign-in' });
  await form.getByPlaceholder('Email').fill(E2E_EMAIL);
  await form.getByPlaceholder('Password').fill('not-the-password');
  await form.getByRole('button', { name: 'Sign in with password' }).click();
  await expect(form.getByRole('alert')).toHaveText('Wrong email or password.');
});
