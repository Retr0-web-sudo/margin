import { migrateDatabase } from './schema.js';

migrateDatabase().then(() => {
  console.log('Migration complete.');
}).catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
