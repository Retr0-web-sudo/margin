// Apply the additive collaboration upgrade only during an actual Vercel
// production build. Local/preview builds never need production credentials.
import { spawnSync } from 'node:child_process';
if (process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'production') {
  const run = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'db:migrate:collaboration'], { stdio: 'inherit' });
  if (run.error || run.status !== 0) {
    console.error('Collaboration migration failed; keeping existing production deployment.');
    process.exit(1);
  }
}
