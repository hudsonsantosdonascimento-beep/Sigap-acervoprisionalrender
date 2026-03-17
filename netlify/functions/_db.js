import postgres from "postgres";

let _sql = null;

export function getSql() {
  if (_sql) return _sql;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (!url) throw new Error("DATABASE_URL not configured");
  _sql = postgres(url, {
    ssl: process.env.DB_SSL === "false" ? false : "require"
  });
  return _sql;
}

export function isNeonAvailable() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  return Boolean(url && url.startsWith("postgres"));
}

export async function initSchema() {
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS fenix_kv (
      namespace  TEXT NOT NULL,
      key        TEXT NOT NULL,
      payload    TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (namespace, key)
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_fenix_kv_ns_prefix
      ON fenix_kv (namespace, key)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS fenix_state (
      id          TEXT NOT NULL,
      unit        TEXT NOT NULL,
      entity      TEXT NOT NULL,
      payload     JSONB NOT NULL,
      returned_at BIGINT,
      due_at      BIGINT,
      updated_at  TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (unit, entity, id)
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_fenix_state_unit_entity
      ON fenix_state (unit, entity)
  `;

  return { ok: true };
}

export async function ensureSchema() {
  try {
    await initSchema();
  } catch (e) {
    console.error("[Neon] ensureSchema error:", e.message);
  }
}
