import { createHash } from 'node:crypto';
import { chmod, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { leadSchemaSql, LEAD_SCHEMA_VERSION } from './schema';
import type { LeadEnvironment } from './types';

export interface LeadDatabase {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    parameters?: unknown[],
  ): Promise<{ rows: T[] }>;
  transaction<T>(work: (database: LeadDatabase) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  localOnly: boolean;
}

export class LeadStorageUnavailable extends Error {
  constructor() {
    super('Lead storage is unavailable.');
    this.name = 'LeadStorageUnavailable';
  }
}

// LeadDatabase parameters carry JSON as wire text for both database drivers.
export const leadJsonCodec = {
  to: 3802,
  from: [114, 3802],
  serialize(value: unknown): string {
    if (typeof value === 'string') return value;
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new TypeError('A JSON value is required.');
    return encoded;
  },
  parse(value: string): unknown {
    return JSON.parse(value);
  },
};

export async function createPGliteLeadDatabase(directory?: string): Promise<LeadDatabase> {
  const [{ PGlite }, { pg_trgm }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('@electric-sql/pglite/contrib/pg_trgm'),
  ]);
  const client = new PGlite({
    ...(directory ? { dataDir: directory } : {}),
    extensions: { pg_trgm },
  });
  const wrap = (connection: Pick<typeof client, 'query' | 'exec'>): LeadDatabase => ({
    localOnly: true,
    async query<T extends Record<string, unknown>>(sql: string, parameters: unknown[] = []) {
      const result = await connection.query<T>(sql, parameters);
      return { rows: result.rows };
    },
    transaction: (work) => client.transaction((transaction) => work(wrap(transaction))),
    async exec(sql) {
      await connection.exec(sql);
    },
    close: () => client.close(),
  });
  const database = wrap(client);
  await database.exec(leadSchemaSql);
  return database;
}

export async function createPostgresLeadDatabase(url: string, ca?: string): Promise<LeadDatabase> {
  const { default: postgres } = await import('postgres');
  const parsed = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new LeadStorageUnavailable();
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  const client = postgres(url, {
    max: 2,
    prepare: false,
    max_pipeline: 1,
    idle_timeout: 20,
    connect_timeout: 8,
    query_timeout: 10_000,
    ssl: local ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    types: { leadJson: leadJsonCodec },
    onnotice: () => {},
  });
  type Connection = Pick<typeof client, 'unsafe'>;
  const wrap = (connection: Connection): LeadDatabase => ({
    localOnly: false,
    async query<T extends Record<string, unknown>>(sql: string, parameters: unknown[] = []) {
      const rows = await connection.unsafe(sql, parameters as never[]);
      return { rows: rows as unknown as T[] };
    },
    transaction: (work) => client.begin((transaction) => work(wrap(transaction))),
    async exec(sql) {
      await connection.unsafe(sql).simple();
    },
    close: () => client.end({ timeout: 5 }),
  });
  return wrap(client);
}

export async function migrateLeadDatabase(database: LeadDatabase) {
  await database.exec(leadSchemaSql);
}

type DatabaseGlobals = typeof globalThis & {
  stormLeadDatabases?: Map<string, Promise<LeadDatabase>>;
};

export function leadStorageConfigured(env: LeadEnvironment = process.env) {
  return Boolean(
    env.DATABASE_URL ||
      (env.LEAD_STORAGE_MODE === 'local' &&
        ['development', 'test'].includes(env.NODE_ENV ?? '') &&
        !env.VERCEL),
  );
}

export async function getLeadDatabase(env: LeadEnvironment = process.env): Promise<LeadDatabase> {
  if (!leadStorageConfigured(env)) throw new LeadStorageUnavailable();
  const local = !env.DATABASE_URL;
  let localRoot = '';
  let directory = '';
  if (local) {
    localRoot = path.join(/* turbopackIgnore: true */ process.cwd(), '.local');
    directory = path.resolve(
      /* turbopackIgnore: true */ env.LEAD_LOCAL_DB_PATH || path.join(localRoot, 'lead-db'),
    );
    if (!directory.startsWith(localRoot + path.sep)) throw new LeadStorageUnavailable();
  }
  const key = createHash('sha256')
    .update(local ? directory : JSON.stringify({ url: env.DATABASE_URL, ca: env.DATABASE_SSL_CA }))
    .digest('hex');
  const globals = globalThis as DatabaseGlobals;
  globals.stormLeadDatabases ??= new Map();
  let pending = globals.stormLeadDatabases.get(key);
  if (!pending) {
    pending = (async () => {
      if (local) {
        await mkdir(/* turbopackIgnore: true */ localRoot, { recursive: true, mode: 0o700 });
        await chmod(/* turbopackIgnore: true */ localRoot, 0o700);
        await mkdir(/* turbopackIgnore: true */ directory, { recursive: true, mode: 0o700 });
        await chmod(/* turbopackIgnore: true */ directory, 0o700);
        const database = await createPGliteLeadDatabase(directory);
        if (env.ADDRESS_AUTOCOMPLETE_ENABLED === 'true') {
          const { migrateAddressDatabase } = await import('../address-schema');
          await migrateAddressDatabase(database);
        }
        return database;
      }
      const database = await createPostgresLeadDatabase(env.DATABASE_URL!, env.DATABASE_SSL_CA);
      try {
        const result = await database.query<{ version: number }>(
          'SELECT version FROM storm_leads.schema_versions WHERE version = $1',
          [LEAD_SCHEMA_VERSION],
        );
        if (!result.rows.length) {
          throw new LeadStorageUnavailable();
        }
        return database;
      } catch {
        await database.close().catch(() => {});
        throw new LeadStorageUnavailable();
      }
    })();
    globals.stormLeadDatabases.set(key, pending);
    pending.catch(() => globals.stormLeadDatabases?.delete(key));
  }
  try {
    return await pending;
  } catch {
    throw new LeadStorageUnavailable();
  }
}
