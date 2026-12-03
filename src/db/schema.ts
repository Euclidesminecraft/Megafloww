import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  isAdmin: boolean('is_admin').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const adminConfig = pgTable('admin_config', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  deviceCode: text('device_code').notNull().unique(),
  name: text('name'),
  phone: text('phone'),
  expiryDate: text('expiry_date'),
  isPending: boolean('is_pending').notNull().default(false),
  isBlocked: boolean('is_blocked').notNull().default(false),
  lastCheckInAt: timestamp('last_check_in_at', { withTimezone: true }),
  checkInCount: integer('check_in_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type ClientRow = typeof clients.$inferSelect;
export type NewClientRow = typeof clients.$inferInsert;
