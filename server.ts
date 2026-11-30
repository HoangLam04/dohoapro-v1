import 'dotenv/config';
import Database from 'better-sqlite3';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest } from './functions/lib/router';
import type { D1Database, D1PreparedStatement, Env } from './functions/lib/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local SQLite -> Cloudflare D1 compatible adapter for development & preview
class LocalD1Statement implements D1PreparedStatement {
  private db: Database.Database;
  private sql: string;
  private params: unknown[];

  constructor(db: Database.Database, sql: string, params: unknown[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new LocalD1Statement(this.db, this.sql, values);
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return row as T;
  }

  async run<T = Record<string, unknown>>() {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return {
      success: true,
      meta: {
        changes: info.changes,
        last_row_id: Number(info.lastInsertRowid || 0),
      },
      results: [] as T[],
    };
  }

  async all<T = Record<string, unknown>>() {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as T[];
    return { success: true, results: rows };
  }

  executeSync() {
    const stmt = this.db.prepare(this.sql);
    const trimmed = this.sql.trim().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
      return { success: true, results: stmt.all(...this.params) };
    }
    const info = stmt.run(...this.params);
    return {
      success: true,
      meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid || 0) },
      results: [],
    };
  }
}

class LocalD1Database implements D1Database {
  private db: Database.Database;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
  }

  applyMigrations(migrationsDir: string) {
    if (!fs.existsSync(migrationsDir)) return;
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      this.db.exec(sql);
    }
  }

  prepare(query: string): D1PreparedStatement {
    return new LocalD1Statement(this.db, query);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]> {
    const runAll = this.db.transaction(() => {
      return statements.map((s) => (s as LocalD1Statement).executeSync() as T);
    });
    return runAll();
  }

  async exec(query: string): Promise<unknown> {
    this.db.exec(query);
    return { success: true };
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  const dbPath = path.resolve(__dirname, '.local-d1', 'dohoapro.sqlite');
  const localD1 = new LocalD1Database(dbPath);
  localD1.applyMigrations(path.resolve(__dirname, 'migrations'));

  const buildEnv = (): Env => ({
    DB: localD1,
    APP_URL: process.env.APP_URL,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CSRF_SECRET: process.env.CSRF_SECRET,
    ADMIN_BOOTSTRAP_SECRET: process.env.ADMIN_BOOTSTRAP_SECRET,
    PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET,
    PAYMENT_GATEWAY_PROVIDER: process.env.PAYMENT_GATEWAY_PROVIDER,
    PAYMENT_BANK_CODE: process.env.PAYMENT_BANK_CODE,
    PAYMENT_BANK_ACCOUNT: process.env.PAYMENT_BANK_ACCOUNT,
    PAYMENT_BANK_OWNER: process.env.PAYMENT_BANK_OWNER,
    GOOGLE_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_DRIVE_REFRESH_TOKEN: process.env.GOOGLE_DRIVE_REFRESH_TOKEN,
  });

  // Bridge /api/* to the exact Cloudflare Pages Functions router
  app.use('/api', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${port}`;
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const v of value) headers.append(key, v);
        } else {
          headers.set(key, value);
        }
      }

      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      const rawBody = hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined;

      const webRequest = new Request(fullUrl, {
        method,
        headers,
        body: rawBody ? new Uint8Array(rawBody) : undefined,
      });

      const webResponse = await handleApiRequest(webRequest, buildEnv());

      res.status(webResponse.status);

      const setCookies =
        typeof webResponse.headers.getSetCookie === 'function'
          ? webResponse.headers.getSetCookie()
          : [];

      webResponse.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        res.setHeader(key, value);
      });

      for (const cookie of setCookies) {
        res.append('Set-Cookie', cookie);
      }

      if (!webResponse.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        webResponse.body as unknown as import('node:stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      console.error('[Server API Bridge Error]', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
      }
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`DoHoa Pro server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DoHoa Pro server:', err);
  process.exit(1);
});
