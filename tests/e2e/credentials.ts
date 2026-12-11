// The end-to-end test user, created by `pnpm db:seed:test`. The password is a
// throwaway: the account can only sign in when E2E_TEST_AUTH=1 off Vercel.
export const E2E_EMAIL = 'e2e@example.test';
export const E2E_PASSWORD = process.env.E2E_TEST_PASSWORD || 'e2e-password-not-a-secret';
