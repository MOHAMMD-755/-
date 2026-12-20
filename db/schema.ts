import { bigint, boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';

// Organizer passcode hash (single row, id = 1). Used when ADMIN_PASSCODE is not set.
export const adminAuth = pgTable('admin_auth', {
  id: integer().primaryKey(),
  salt: text().notNull(),
  hash: text().notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

// Organizer login sessions. Only a SHA-256 hash of the bearer token is stored.
export const adminSessions = pgTable('admin_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
});

// Per-IP attempt counters for login / first-time setup.
export const rateLimits = pgTable('rate_limits', {
  ip: text().primaryKey(),
  count: integer().notNull(),
  resetAt: bigint('reset_at', { mode: 'number' }).notNull(),
});

// Trips catalog shown on the visitor registration page.
export const trips = pgTable('trips', {
  id: text().primaryKey(),
  position: integer().notNull(),
  isOpen: boolean('is_open').notNull().default(true),
  data: jsonb().notNull(),
});

// Global organizer settings (single row, id = 1).
export const organizerSettings = pgTable('organizer_settings', {
  id: integer().primaryKey(),
  organizerPhone: text('organizer_phone').notNull().default(''),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(0),
});
