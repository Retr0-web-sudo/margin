import { migrateCollaboration } from './collaborationSchema.js';

migrateCollaboration().then(() => {
  console.log('Margin collaboration migration complete.');
}).catch(() => {
  // Avoid logging connection strings / driver response details in deployment logs.
  console.error('Margin collaboration migration failed; existing production remains unchanged.');
  process.exitCode = 1;
});
