export type UserRole = 'FREE' | 'VIP' | 'ADMIN';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<{
    success: boolean;
    meta?: { changes?: number; last_row_id?: number };
    results?: T[];
  }>;
  all<T = Record<string, unknown>>(): Promise<{
    success: boolean;
    results: T[];
  }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
  exec?(query: string): Promise<unknown>;
}

export interface Env {
  DB: D1Database;
  APP_URL?: string;
  SESSION_SECRET?: string;
  CSRF_SECRET?: string;
  ADMIN_BOOTSTRAP_SECRET?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  PAYMENT_GATEWAY_PROVIDER?: string;
  PAYMENT_BANK_CODE?: string;
  PAYMENT_BANK_ACCOUNT?: string;
  PAYMENT_BANK_OWNER?: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_REFRESH_TOKEN?: string;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  avatar_url: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface SafeUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  effectiveRole: UserRole;
  vipActive: boolean;
  vipExpiresAt: string | null;
  vipPlanName: string | null;
  createdAt: string;
}

export interface AuthContext {
  user: SafeUser;
  sessionId: string;
  csrfToken: string;
}
