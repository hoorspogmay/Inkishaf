import { pgTable, serial, text, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const entitiesTable = pgTable("entities", {
  id: serial("id").primaryKey(),
  canonicalName: text("canonical_name").notNull(),
  canonicalNameUrdu: text("canonical_name_urdu"),
  cnic: text("cnic"),
  province: text("province").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertEntitySchema = createInsertSchema(entitiesTable).omit({ id: true, createdAt: true });
export type InsertEntity = z.infer<typeof insertEntitySchema>;
export type Entity = typeof entitiesTable.$inferSelect;

export const rawRecordsTable = pgTable("raw_records", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(), // fbr, excise, utility, land_registry
  rawName: text("raw_name").notNull(),
  cnicFragment: text("cnic_fragment"),
  payloadJson: text("payload_json").notNull().default("{}"),
  ingestedAt: timestamp("ingested_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRawRecordSchema = createInsertSchema(rawRecordsTable).omit({ id: true, ingestedAt: true });
export type InsertRawRecord = z.infer<typeof insertRawRecordSchema>;
export type RawRecord = typeof rawRecordsTable.$inferSelect;

export const entityRecordLinksTable = pgTable("entity_record_links", {
  id: serial("id").primaryKey(),
  entityId: serial("entity_id").notNull().references(() => entitiesTable.id),
  rawRecordId: serial("raw_record_id").notNull().references(() => rawRecordsTable.id),
  matchConfidence: real("match_confidence").notNull(),
  matchMethod: text("match_method").notNull(),
});

export const insertEntityRecordLinkSchema = createInsertSchema(entityRecordLinksTable).omit({ id: true });
export type InsertEntityRecordLink = z.infer<typeof insertEntityRecordLinkSchema>;
export type EntityRecordLink = typeof entityRecordLinksTable.$inferSelect;
