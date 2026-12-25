import './env.js';
import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error(
    'DATABASE_URL is not set. Add it to .env for local runs, or to the Vercel project environment variables.'
  );
}

/** Neon serverless HTTP driver: works locally and inside Vercel functions. */
export const sql = neon(url);
