import { pgTable, serial, text, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { entitiesTable } from "./entities";

export const caseStatusEnum = pgEnum("case_status", ["open", "under_review", "escalated", "closed"]);

export const casesTable = pgTable("cases", {
  id: serial("id").primaryKey(),
  entityId: integer("entity_id").notNull().references(() => entitiesTable.id),
  status: caseStatusEnum("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCaseSchema = createInsertSchema(casesTable).omit({ id: true, createdAt: true });
export type InsertCase = z.infer<typeof insertCaseSchema>;
export type Case = typeof casesTable.$inferSelect;

export const caseDossiersTable = pgTable("case_dossiers", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull().references(() => casesTable.id),
  contentJson: text("content_json").notNull().default("[]"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCaseDossierSchema = createInsertSchema(caseDossiersTable).omit({ id: true, generatedAt: true });
export type InsertCaseDossier = z.infer<typeof insertCaseDossierSchema>;
export type CaseDossier = typeof caseDossiersTable.$inferSelect;

export const auditLogsTable = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  action: text("action").notNull(),
  targetEntityId: integer("target_entity_id"),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
});
