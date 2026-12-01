import { DatabaseSync } from 'node:sqlite';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';

const { Pool } = pg;

export function convertPlaceholders(sql) {
  let out = '';
  let paramIndex = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      paramIndex++;
      out += `$${paramIndex}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function adaptDdlForPostgres(sql) {
  return sql
    .replace(/\bBLOB\b/g, 'BYTEA')
    .replace(/\bINTEGER\s+NOT\s+NULL\s+DEFAULT\s+1\b/g, 'INTEGER NOT NULL DEFAULT 1');
}

export async function createDbAdapter({ filename = ':memory:', databaseUrl = '' } = {}) {
  const cleanUrl = typeof databaseUrl === 'string' ? databaseUrl.trim() : '';

  if (cleanUrl) {
    const isLocalPg = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(cleanUrl);
    const disableSsl = /[?&]sslmode=disable/i.test(cleanUrl) || process.env.PGSSLMODE === 'disable';
    const pool = new Pool({
      connectionString: cleanUrl,
      ssl: isLocalPg || disableSsl ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000
    });
    const txContext = new AsyncLocalStorage();

    const executor = () => txContext.getStore() ?? pool;

    async function exec(ddl) {
      const adapted = adaptDdlForPostgres(ddl);
      await executor().query(adapted);
    }

    async function all(sql, ...params) {
      const res = await executor().query(convertPlaceholders(sql), params);
      return res.rows;
    }

    async function get(sql, ...params) {
      const res = await executor().query(convertPlaceholders(sql), params);
      return res.rows[0];
    }

    async function run(sql, ...params) {
      const res = await executor().query(convertPlaceholders(sql), params);
      return { changes: res.rowCount ?? 0 };
    }

    async function transaction(fn) {
      const existingClient = txContext.getStore();
      if (existingClient) {
        return await fn();
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await txContext.run(client, fn);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          /* ignore rollback error */
        }
        throw error;
      } finally {
        client.release();
      }
    }

    return {
      dialect: 'postgres',
      isPostgres: true,
      rawDb: pool,
      authDatabase: pool,
      exec,
      get,
      all,
      run,
      transaction,
      async close() {
        await pool.end();
      }
    };
  }

  // Default: local / in-memory SQLite (zero external dependencies for dev & tests)
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');

  const sqliteTxContext = new AsyncLocalStorage();
  let sqliteTxTail = Promise.resolve();

  async function exec(ddl) {
    db.exec(ddl);
  }

  async function all(sql, ...params) {
    return db.prepare(sql).all(...params);
  }

  async function get(sql, ...params) {
    return db.prepare(sql).get(...params);
  }

  async function run(sql, ...params) {
    const res = db.prepare(sql).run(...params);
    return { changes: Number(res.changes ?? 0) };
  }

  async function transaction(fn) {
    if (sqliteTxContext.getStore()) {
      return await fn();
    }
    const prev = sqliteTxTail;
    let release;
    sqliteTxTail = new Promise(resolve => {
      release = resolve;
    });
    await prev;
    try {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await sqliteTxContext.run(true, fn);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } finally {
      release();
    }
  }

  return {
    dialect: 'sqlite',
    isPostgres: false,
    rawDb: db,
    authDatabase: db,
    exec,
    get,
    all,
    run,
    transaction,
    async close() {
      db.close();
    }
  };
}
