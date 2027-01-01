import { createClient, type Client, type ResultSet, type Row } from "@libsql/client";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Hosted Turso database client.
 *
 * In production, TURSO_DATABASE_URL and TURSO_AUTH_TOKEN connect to Turso Cloud.
 * For local development without Turso settings, the same async API runs on the
 * local SQLite file at data/dari.db (or DATABASE_PATH).
 */

export type SqlValue = string | number | bigint | boolean | null | undefined | Uint8Array | Date;

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface PreparedStatement {
  get<T = Record<string, unknown>>(...args: SqlValue[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(...args: SqlValue[]): Promise<T[]>;
  run(...args: SqlValue[]): Promise<RunResult>;
}

function normalizeArg(value: SqlValue): string | number | bigint | boolean | null | Uint8Array | Date {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

function rowToObject(result: ResultSet, index: number): Record<string, unknown> {
  const row: Row = result.rows[index];
  const record: Record<string, unknown> = {};
  for (let i = 0; i < result.columns.length; i += 1) {
    const value = row[i];
    record[result.columns[i]] = typeof value === "bigint" && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;
  }
  return record;
}

export class Db {
  private readonly client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  prepare(sql: string): PreparedStatement {
    const execute = (args: SqlValue[]) =>
      this.client.execute({ sql, args: args.map(normalizeArg) });

    return {
      get: async <T = Record<string, unknown>>(...args: SqlValue[]): Promise<T | undefined> => {
        const result = await execute(args);
        if (!result.rows.length) return undefined;
        return rowToObject(result, 0) as T;
      },
      all: async <T = Record<string, unknown>>(...args: SqlValue[]): Promise<T[]> => {
        const result = await execute(args);
        return result.rows.map((_, index) => rowToObject(result, index) as T);
      },
      run: async (...args: SqlValue[]): Promise<RunResult> => {
        const result = await execute(args);
        return {
          changes: result.rowsAffected,
          lastInsertRowid: Number(result.lastInsertRowid ?? 0),
        };
      },
    };
  }

  /** Runs several statements in one database transaction. */
  async batch(statements: Array<{ sql: string; args?: SqlValue[] }>): Promise<void> {
    await this.client.batch(
      statements.map((statement) => ({
        sql: statement.sql,
        args: (statement.args ?? []).map(normalizeArg),
      }))
    );
  }
}

const globalForDb = globalThis as unknown as { __dariDb?: Db };

function createDb(): Db {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (url) {
    return new Db(createClient({ url, authToken }));
  }
  const configured = process.env.DATABASE_PATH?.trim();
  const file = configured || path.join(process.cwd(), "data", "dari.db");
  return new Db(createClient({ url: pathToFileURL(path.resolve(file)).href }));
}

export function getDb(): Db {
  if (!globalForDb.__dariDb) {
    globalForDb.__dariDb = createDb();
  }
  return globalForDb.__dariDb;
}
