import { PGlite, type Transaction } from '@electric-sql/pglite';

/** Test-only Neon template adapter: executes parameterized SQL in actual Postgres WASM. */
export function createTestDatabase() {
  const engine = new PGlite();
  type Query = { statement: string; values: unknown[]; then: Promise<unknown[]>['then'] };
  const execute = async (statement: string, values: unknown[], tx?: Transaction) =>
    (await (tx ?? engine).query(statement, values)).rows;
  const query = (parts: TemplateStringsArray, ...values: unknown[]): Query => {
    const statement = parts.reduce((text, part, index) => text + (index ? `$${index}` : '') + part, '');
    return { statement, values, then: (yes, no) => execute(statement, values).then(yes, no) };
  };
  const sql = Object.assign(query, {
    transaction: (queries: Query[]) => engine.transaction(async tx => {
      const results = [];
      for (const q of queries) results.push(await execute(q.statement, q.values, tx));
      return results;
    }),
  });
  return { sql, close: () => engine.close() };
}
