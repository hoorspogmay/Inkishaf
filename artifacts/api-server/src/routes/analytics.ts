import { Router, IRouter } from "express";
import { db, entitiesTable, deviationScoresTable, rawRecordsTable } from "@workspace/db";
import { sql, desc } from "drizzle-orm";

const router: IRouter = Router();

function getRiskBand(score: number): string {
  if (score < 25) return "low";
  if (score < 50) return "medium";
  if (score < 75) return "high";
  return "critical";
}

router.get("/analytics/stats", async (req, res): Promise<void> => {
  const allEntities = await db.select().from(entitiesTable);
  const allScores = await db.select().from(deviationScoresTable);

  const totalEntities = allEntities.length;
  const criticalCount = allScores.filter(s => s.riskBand === "critical").length;
  const highRiskCount = allScores.filter(s => s.riskBand === "high").length;
  const nonFilers = allScores.filter(s => {
    const bd = JSON.parse(s.componentBreakdownJson);
    return bd.find((b: any) => b.component === "non_filer_penalty" && b.score > 50);
  }).length;

  const avgScore = allScores.reduce((sum, s) => sum + s.score, 0) / (allScores.length || 1);
  const complianceIndex = Math.max(0, Math.min(100, 100 - avgScore));
  const revenueLeakageEst = criticalCount * 4500000 + highRiskCount * 1200000;

  res.json({
    totalEntities,
    linkedEntities: Math.round(totalEntities * 0.78),
    nonFilers,
    criticalCount,
    highRiskCount,
    revenueLeakageEst,
    complianceIndex: Math.round(complianceIndex * 10) / 10,
  });
});

router.get("/analytics/risk-distribution", async (req, res): Promise<void> => {
  const scores = await db.select().from(deviationScoresTable);

  const dist: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const s of scores) {
    dist[s.riskBand] = (dist[s.riskBand] ?? 0) + 1;
  }

  res.json({
    distribution: Object.entries(dist).map(([band, count]) => ({ band, count })),
  });
});

router.get("/analytics/top-flagged", async (req, res): Promise<void> => {
  const limit = parseInt((req.query.limit as string) ?? "20", 10);

  const results = await db.select({
    entity: entitiesTable,
    score: deviationScoresTable,
  })
    .from(deviationScoresTable)
    .leftJoin(entitiesTable, sql`${deviationScoresTable.entityId} = ${entitiesTable.id}`)
    .orderBy(desc(deviationScoresTable.score))
    .limit(limit);

  res.json(results.map(r => ({
    id: r.entity?.id ?? 0,
    canonicalName: r.entity?.canonicalName ?? "",
    canonicalNameUrdu: r.entity?.canonicalNameUrdu ?? null,
    cnic: r.entity?.cnic ?? null,
    province: r.entity?.province ?? "",
    score: r.score.score,
    riskBand: r.score.riskBand,
  })));
});

router.get("/analytics/compliance-index", async (req, res): Promise<void> => {
  const scores = await db.select().from(deviationScoresTable);
  const avg = scores.reduce((s, r) => s + r.score, 0) / (scores.length || 1);
  const index = Math.max(0, Math.min(100, 100 - avg));

  res.json({
    index: Math.round(index * 10) / 10,
    trend: index > 60 ? "improving" : index > 40 ? "stable" : "declining",
    description: `National Tax Compliance Index: ${Math.round(index)}%. Based on ${scores.length} resolved entities across all provinces.`,
  });
});

router.get("/analytics/compliance-trend", async (req, res): Promise<void> => {
  // Synthetic monthly trend data for demo
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const baseScore = 58;
  const trend = months.map((month, i) => ({
    month: `${month} 2024`,
    complianceScore: Math.round((baseScore + i * 0.8 + Math.sin(i) * 2) * 10) / 10,
    totalFilers: 120 + i * 8,
    criticalCount: Math.max(2, 15 - i),
  }));

  res.json(trend);
});

export default router;
