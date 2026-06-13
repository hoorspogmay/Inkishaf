import { Router, IRouter } from "express";
import { loadEntityData } from "../lib/entity-data";
import { runResolutionPipeline, jaroWinkler, embed, cosine } from "../lib/resolution";
import { normalizeName, transliterationExamples } from "../lib/urdu";

const router: IRouter = Router();

/**
 * GET /resolution/pipeline
 * Runs the live 4-level unsupervised entity resolution pipeline over all raw
 * records and returns level statistics, clusters and confidence distribution.
 */
router.get("/resolution/pipeline", async (_req, res): Promise<void> => {
  const data = await loadEntityData();
  const result = runResolutionPipeline(data.resolutionRecords);

  const recordName = new Map(data.resolutionRecords.map((r) => [r.id, r.rawName]));
  const recordSource = new Map(data.resolutionRecords.map((r) => [r.id, r.source]));

  res.json({
    records: result.records,
    candidatePairs: result.candidatePairs,
    totalDecisions: result.decisions.length,
    levelStats: result.levelStats,
    confidenceDistribution: result.confidenceDistribution,
    clusters: result.clusters.slice(0, 12).map((c) => ({
      clusterId: c.clusterId,
      canonicalName: c.canonicalName,
      confidence: c.confidence,
      members: c.recordIds.map((id) => ({
        recordId: id,
        rawName: recordName.get(id) ?? "",
        source: recordSource.get(id) ?? "",
      })),
    })),
    sampleDecisions: result.decisions
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 20)
      .map((d) => ({
        recordA: { id: d.recordA, name: recordName.get(d.recordA) ?? "" },
        recordB: { id: d.recordB, name: recordName.get(d.recordB) ?? "" },
        level: d.level,
        method: d.method,
        confidence: d.confidence,
        signals: d.signals,
      })),
  });
});

/**
 * POST /resolution/resolve
 * Live demo: resolve an arbitrary name (English / Roman Urdu / Urdu script)
 * against the canonical entity registry, with per-level scoring transparency.
 */
router.post("/resolution/resolve", async (req, res): Promise<void> => {
  const { name } = req.body as { name?: string };
  if (!name || !name.trim()) {
    res.status(400).json({ error: "Name required" });
    return;
  }

  const data = await loadEntityData();
  const queryNorm = normalizeName(name);
  const queryEmbedding = embed(queryNorm.canonical || name);

  const matches = [...data.entitiesById.values()]
    .map((e) => {
      const targetNorm = normalizeName(e.canonicalName);
      const exact = queryNorm.canonical.length > 0 && queryNorm.canonical === targetNorm.canonical;
      const jw = jaroWinkler(queryNorm.canonical, targetNorm.canonical);
      const shared = queryNorm.tokens.filter((t) => targetNorm.tokens.includes(t)).length;
      const tokenOverlap = targetNorm.tokens.length ? shared / Math.max(queryNorm.tokens.length, targetNorm.tokens.length) : 0;
      const embSim = cosine(queryEmbedding, embed(targetNorm.canonical));
      const score = exact ? 1 : Math.min(0.98, 0.45 * jw + 0.3 * tokenOverlap + 0.25 * Math.max(0, embSim));
      const level = exact ? 1 : score >= 0.82 ? 2 : score >= 0.6 ? 3 : 4;
      return {
        entityId: e.id,
        canonicalName: e.canonicalName,
        canonicalNameUrdu: e.canonicalNameUrdu,
        province: e.province,
        confidence: Math.round(score * 100),
        matchLevel: level,
        method: exact ? "rule_based_exact" : score >= 0.82 ? "probabilistic_jw_tfidf" : "embedding_cosine",
        signals: {
          jaro_winkler: Math.round(jw * 100) / 100,
          token_overlap: Math.round(tokenOverlap * 100) / 100,
          embedding_cosine: Math.round(Math.max(0, embSim) * 100) / 100,
        },
      };
    })
    .filter((m) => m.confidence >= 35)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5);

  res.json({
    query: {
      raw: queryNorm.raw,
      romanized: queryNorm.romanized,
      canonical: queryNorm.canonical,
      script: queryNorm.script,
      tokens: queryNorm.tokens,
    },
    matches,
  });
});

/**
 * GET /resolution/transliteration
 * Urdu Transliteration Layer demo table.
 */
router.get("/resolution/transliteration", async (_req, res): Promise<void> => {
  res.json({ examples: transliterationExamples() });
});

export default router;
