import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const events = sqliteTable('events', { id: text().primaryKey(), company: text().notNull().default('united'), name: text().notNull(), date: text().notNull(), location: text().notNull(), status: text().notNull(), created: integer().notNull(), teamCount: integer('team_count').notNull().default(4), rosterRevision: integer('roster_revision').notNull().default(0), teamSettings: text('team_settings').notNull().default('{}'), teamSettingsVersion: integer('team_settings_version').notNull().default(0), deletedAt: integer('deleted_at') });
export const players = sqliteTable('players', { id: text().primaryKey(), event: text().notNull(), team: integer().notNull().default(0), attendance: text().notNull().default('pending'), data: text().notNull(), version: integer().notNull().default(0), goals: integer().notNull().default(0) });
export const evaluations = sqliteTable('evaluations', { player: text().primaryKey(), data: text().notNull(), version: integer().notNull().default(0), updated: integer().notNull(), author: text().notNull() });
export const news = sqliteTable('news', { id: text().primaryKey(), event: text().notNull(), team: integer().notNull(), player: text(), text: text().notNull(), kind: text().notNull(), announced: integer().notNull().default(0), created: integer().notNull() });
export const access = sqliteTable('access', { id: text().primaryKey(), event: text().notNull(), role: text().notNull(), team: integer().notNull(), hash: text().notNull() });
export const sessions = sqliteTable('sessions', { hash: text().primaryKey(), role: text().notNull(), event: text().notNull(), team: integer().notNull(), expires: integer().notNull() });
export const loginAttempts = sqliteTable('login_attempts', { key: text().primaryKey(), count: integer().notNull(), reset: integer().notNull() });

export const exitForms = sqliteTable('exit_forms', { player: text().primaryKey(), data: text().notNull(), status: text().notNull(), version: integer().notNull().default(1), updated: integer().notNull(), submittedAt: integer('submitted_at') });

export const dossiers = sqliteTable('dossiers', { player: text().primaryKey(), data: text().notNull(), source: text().notNull(), status: text().notNull(), version: integer().notNull().default(1), updated: integer().notNull() });
