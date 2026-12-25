import { sql } from './db.js';

const SEED_USERS = [
  { name: 'Jordan Dale', email: 'jordan@example.test' },
  { name: 'Maya Chen', email: 'maya@example.test' },
  { name: 'Alex Rivera', email: 'alex@example.test' },
];

const SAMPLE_DOC = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Project brief' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'A lightweight workspace for shared thinking.' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Overview' }] },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Good collaboration starts with a clear place to write.' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Margin makes it easy to create, revise, and share a document without losing sight of the work itself.' }],
    },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'What we are building' }] },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A focused rich-text writing environment.' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Simple owner and shared-editor access.' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Persistent, reliable document state.' }] }] },
      ],
    },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Next steps' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Make the essential flows work before adding more.' }] },
  ],
};

/** Idempotent: safe to run on every deploy/local setup. */
export async function ensureSeed(): Promise<void> {
  for (const user of SEED_USERS) {
    await sql`
      INSERT INTO users (name, email)
      VALUES (${user.name}, ${user.email})
      ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
    `;
  }
  await sql`
    INSERT INTO documents (owner_id, title, content)
    SELECT u.id, 'Project brief', ${JSON.stringify(SAMPLE_DOC)}::jsonb
    FROM users u
    WHERE u.email = 'jordan@example.test'
      AND NOT EXISTS (SELECT 1 FROM documents)
  `;
}

const isDirectRun = Boolean(process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1]));
if (isDirectRun) {
  ensureSeed()
    .then(() => {
      console.log('Seed complete: 3 demo users, sample document.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}


