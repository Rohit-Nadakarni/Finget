import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportStore } from '../report-store.js';

function makeMemoryPostgres() {
  const rows = new Map();
  const statements = [];
  let tableCreates = 0;
  return {
    rows,
    statements,
    get tableCreates() { return tableCreates; },
    async query(sql, params = []) {
      statements.push({ sql, params });
      if (sql.startsWith('CREATE TABLE')) {
        tableCreates += 1;
        return { rows: [] };
      }
      if (sql.startsWith('INSERT INTO retirement_reports')) {
        const [userId, json] = params;
        rows.set(userId, { report_payload: JSON.parse(json), updated_at: new Date('2026-12-22T00:00:00Z') });
        return { rows: [] };
      }
      if (sql.startsWith('SELECT report_payload')) {
        const [userId] = params;
        const row = rows.get(userId);
        return { rows: row ? [row] : [] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

test('report store creates its table once, saves output, and overwrites it on update', async () => {
  const database = makeMemoryPostgres();
  const store = createReportStore(database);
  const original = { report: { fundedPct: 82 }, profile: { current_age: 40 } };
  const updated = { report: { fundedPct: 91 }, profile: { current_age: 41 } };

  await store.save('user-1', original);
  assert.deepEqual((await store.get('user-1')).reportPayload, original);
  await store.save('user-1', updated);

  const saved = await store.get('user-1');
  assert.deepEqual(saved.reportPayload, updated);
  assert.equal(database.rows.size, 1);
  assert.equal(database.tableCreates, 1);
});

test('report store scopes reads and writes to the Clerk user ID', async () => {
  const database = makeMemoryPostgres();
  const store = createReportStore(database);
  await store.save('user-1', { report: { fundedPct: 75 } });
  await store.save('user-2', { report: { fundedPct: 88 } });

  assert.equal((await store.get('user-1')).reportPayload.report.fundedPct, 75);
  assert.equal((await store.get('user-2')).reportPayload.report.fundedPct, 88);
  assert.equal(await store.get('user-3'), null);
  assert.deepEqual(database.statements.filter(({ sql }) => sql.startsWith('SELECT')).map(({ params }) => params[0]), ['user-1', 'user-2', 'user-3']);
});

test('report store passes user IDs as SQL parameters and rejects missing database configuration', async () => {
  const database = makeMemoryPostgres();
  const store = createReportStore(database);
  await store.save("user' OR '1'='1", { report: {} });
  const insert = database.statements.find(({ sql }) => sql.startsWith('INSERT'));
  assert.deepEqual(insert.params, ["user' OR '1'='1", '{"report":{}}']);
  assert.equal(insert.sql.includes("user' OR '1'='1"), false);

  const unconfiguredStore = createReportStore(null);
  await assert.rejects(() => unconfiguredStore.get('user-1'), /DATABASE_URL is not configured/);
});
