import { expect, type Page } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD } from './credentials';

/** Signs in as the seeded test user and waits for /log. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/signin');
  const form = page.getByRole('form', { name: 'Test sign-in' });
  await form.getByPlaceholder('Email').fill(E2E_EMAIL);
  await form.getByPlaceholder('Password').fill(E2E_PASSWORD);
  await form.getByRole('button', { name: 'Sign in with password' }).click();
  await page.waitForURL('**/log');
  await expect(page.getByRole('heading', { name: 'Log a match' })).toBeVisible();
}
