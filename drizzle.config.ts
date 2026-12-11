import { defineConfig } from 'drizzle-kit';

// Locally, read .env.local; on Vercel and in CI the variables are already set.
try {
  process.loadEnvFile('.env.local');
} catch {
  // No .env.local: fine.
}

// Migrations use the direct (non-pooled) connection.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  casing: 'snake_case',
  dbCredentials: { url: url ?? '' },
  strict: true,
  verbose: true,
});
