import { pgTable, serial, integer, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { entitiesTable } from "./entities";

export const riskBandEnum = pgEnum("risk_band", ["low", "medium", "high", "critical"]);

export const deviationScoresTable = pgTable("deviation_scores", {
  id: serial("id").primaryKey(),
  entityId: serial("entity_id").notNull().references(() => entitiesTable.id),
  score: integer("score").notNull(),
  riskBand: riskBandEnum("risk_band").notNull(),
  componentBreakdownJson: text("component_breakdown_json").notNull().default("[]"),
  computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertDeviationScoreSchema = createInsertSchema(deviationScoresTable).omit({ id: true, computedAt: true });
export type InsertDeviationScore = z.infer<typeof insertDeviationScoreSchema>;
export type DeviationScore = typeof deviationScoresTable.$inferSelect;
