export function createReportStore(database) {
  let tableReady;

  async function ensureTable() {
    if (!database) throw new Error('DATABASE_URL is not configured.');
    tableReady ||= database.query(`CREATE TABLE IF NOT EXISTS retirement_reports (
      clerk_user_id TEXT PRIMARY KEY,
      report_payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await tableReady;
  }

  return {
    async save(userId, payload) {
      await ensureTable();
      await database.query(
        `INSERT INTO retirement_reports (clerk_user_id, report_payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (clerk_user_id) DO UPDATE
         SET report_payload = EXCLUDED.report_payload, updated_at = NOW()`,
        [userId, JSON.stringify(payload)],
      );
    },

    async get(userId) {
      await ensureTable();
      const result = await database.query(
        'SELECT report_payload, updated_at FROM retirement_reports WHERE clerk_user_id = $1',
        [userId],
      );
      const row = result.rows[0];
      return row ? { reportPayload: row.report_payload, updatedAt: row.updated_at } : null;
    },
  };
}
