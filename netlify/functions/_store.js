import { isNeonAvailable, getSql, ensureSchema } from "./_db.js";

// ─────────────────────────────────────────────
// NeonStore — PostgreSQL (ÚNICO BACKEND)
// ─────────────────────────────────────────────
let _neonSchemaInit = false;

class NeonStore {
  constructor(namespace) {
    this.namespace = namespace;
  }

  static isAvailable() {
    return isNeonAvailable();
  }

  async _ensureSchema() {
    if (!_neonSchemaInit) {
      await ensureSchema();
      _neonSchemaInit = true;
    }
  }

  async setJSON(key, value) {
    await this._ensureSchema();
    const sql = getSql();
    const ns = this.namespace;
    const k = String(key);
    const payload = JSON.stringify(value);
    await sql`
      INSERT INTO fenix_kv (namespace, key, payload, updated_at)
      VALUES (${ns}, ${k}, ${payload}, now())
      ON CONFLICT (namespace, key)
      DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()
    `;
  }

  async get(key, opts = {}) {
    await this._ensureSchema();
    const sql = getSql();
    const ns = this.namespace;
    const k = String(key);
    const rows = await sql`
      SELECT payload FROM fenix_kv
      WHERE namespace = ${ns} AND key = ${k}
      LIMIT 1
    `;
    if (!rows.length) return null;
    const text = String(rows[0].payload || "");
    if (opts.type === "json") {
      try { return JSON.parse(text); } catch { return null; }
    }
    return text;
  }

  async delete(key) {
    await this._ensureSchema();
    const sql = getSql();
    const ns = this.namespace;
    const k = String(key);
    await sql`
      DELETE FROM fenix_kv
      WHERE namespace = ${ns} AND key = ${k}
    `;
  }

  async list({ prefix = "" } = {}) {
    await this._ensureSchema();
    const sql = getSql();
    const ns = this.namespace;
    const p = String(prefix || "");
    const rows = await sql`
      SELECT key FROM fenix_kv
      WHERE namespace = ${ns}
        AND key LIKE ${p + "%"}
      ORDER BY key ASC
    `;
    return { blobs: rows.map((r) => ({ key: r.key })) };
  }
}

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────
export function getStorageBackend() {
  if (NeonStore.isAvailable()) return "neon";
  return "none";
}

export function getStorageDiagnostics() {
  return {
    backend: getStorageBackend(),
    neonConfigured: isNeonAvailable()
  };
}

export function getStore(name) {
  const namespace = String(name);
  if (!NeonStore.isAvailable()) {
    throw new Error("storage_env_missing: configure DATABASE_URL com a string de conexão Neon PostgreSQL");
  }
  return new NeonStore(namespace);
}
