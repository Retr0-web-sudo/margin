/** Explicit, repeat-safe migration; no production DDL runs during requests. */
import { sql } from './db.js';

export async function migrateCollaboration(): Promise<void> {
  // Existing core table has an automatically named CHECK from the original DDL.
  // Each DO statement is atomic. Upgrade only this known role constraint, preserve all rows.
  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(hashtext('margin-collaboration-v1'))`,
    sql`
    DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid='document_access'::regclass AND conname='document_access_role_check'
          AND position('viewer' in pg_get_constraintdef(oid))=0
      ) THEN
        ALTER TABLE document_access DROP CONSTRAINT document_access_role_check;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid='document_access'::regclass AND conname='document_access_role_check'
      ) THEN
        ALTER TABLE document_access ADD CONSTRAINT document_access_role_check CHECK (role IN ('editor','viewer'));
      END IF;
    END $$
  `,
    sql`
    CREATE TABLE IF NOT EXISTS document_presence (
      document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (document_id, user_id)
    )
  `,
    sql`
    CREATE TABLE IF NOT EXISTS document_comments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 2000),
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `,
    sql`CREATE INDEX IF NOT EXISTS document_comments_doc_time_idx ON document_comments(document_id, created_at DESC)`,
    sql`
    CREATE TABLE IF NOT EXISTS document_versions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      editor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      content jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `,
    sql`CREATE INDEX IF NOT EXISTS document_versions_doc_time_idx ON document_versions(document_id, created_at DESC)`,
  ]);
}
