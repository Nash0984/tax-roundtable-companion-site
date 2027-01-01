import 'dotenv/config';
import { seedDatabase } from './seed-data.ts';
import { createPool } from './index.ts';

async function main() {
  await seedDatabase();
  console.log('Cloud SQL PostgreSQL seed completed.');
  await createPool().end();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
