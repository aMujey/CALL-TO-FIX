import { execSync } from 'node:child_process';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/calltofix_test';

/** Rebuild the test database from migrations once per run. */
export default function setup() {
  execSync('npx prisma migrate reset --force', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: TEST_DB, PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: 'yes' },
  });
}
