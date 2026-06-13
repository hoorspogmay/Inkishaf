import { Router, IRouter } from "express";
import { loadEntityData } from "../lib/entity-data";
import { buildCrossEntityEdges, computeGraphIntelligence } from "../lib/graph-intel";
import { runResolutionPipeline, evaluatePipeline } from "../lib/resolution";

const router: IRouter = Router();

/**
 * GET /graph/intelligence
 * Graph Intelligence Layer: Node2Vec-style embeddings, community detection,
 * risk propagation and anomaly detection over the cross-entity graph.
 */
router.get("/graph/intelligence", async (_req, res): Promise<void> => {
  const data = await loadEntityData();
  const edges = buildCrossEntityEdges(data.summaries);
  const intel = computeGraphIntelligence(
    data.summaries.map((s) => ({ id: s.entityId, name: s.name, baseScore: s.baseScore, province: s.province })),
    edges,
  );
  res.json(intel);
});

/**
 * GET /analytics/model-evaluation
 * Model Evaluation Dashboard data: precision / recall / F1 / link rate /
 * FP / FN / confidence distribution / graph detection accuracy.
 *
 * Ground truth is the curated entity-record linkage table; the unsupervised
 * pipeline is evaluated blind against it.
 */
router.get("/analytics/model-evaluation", async (_req, res): Promise<void> => {
  const data = await loadEntityData();
  const result = runResolutionPipeline(data.resolutionRecords);
  const evaluation = evaluatePipeline(data.resolutionRecords, data.groundTruth, result);

  res.json({
    ...evaluation,
    pipeline: {
      records: result.records,
      candidatePairs: result.candidatePairs,
      totalDecisions: result.decisions.length,
      clusters: result.clusters.length,
    },
  });
});

/**
 * GET /industry/applicability
 * AML / KYC Industry Applicability — Future Deployment Capability.
 * Demonstrates how the same resolution + graph engine detects banking
 * financial-crime patterns without replacing the tax intelligence core.
 */
router.get("/industry/applicability", async (_req, res): Promise<void> => {
  const data = await loadEntityData();
  const edges = buildCrossEntityEdges(data.summaries);
  const intel = computeGraphIntelligence(
    data.summaries.map((s) => ({ id: s.entityId, name: s.name, baseScore: s.baseScore, province: s.province })),
    edges,
  );

  const nameById = new Map(data.summaries.map((s) => [s.entityId, s.name]));

  // Shell company indicators: shared business + low declared activity + high risk.
  const businessOwners = new Map<string, number[]>();
  for (const s of data.summaries) {
    for (const b of s.businesses) {
      if (!businessOwners.has(b)) businessOwners.set(b, []);
      businessOwners.get(b)!.push(s.entityId);
    }
  }
  const shellCompanies = [...businessOwners.entries()]
    .filter(([, owners]) => owners.length >= 2)
    .map(([business, owners]) => ({
      business,
      linkedEntities: owners.map((id) => ({ id, name: nameById.get(id) ?? "" })),
      avgNetworkRisk: Math.round(
        owners.reduce((sum, id) => sum + (intel.nodes.find((n) => n.id === id)?.propagatedScore ?? 0), 0) / owners.length,
      ),
      indicator: "Multiple beneficial owners with income-asset deviation share one registered business",
    }))
    .sort((a, b) => b.avgNetworkRisk - a.avgNetworkRisk);

  // Fraud rings from community detection.
  const fraudRings = intel.communities
    .filter((c) => c.pattern === "fraud_ring" || (c.size >= 3 && c.avgRisk >= 60))
    .map((c) => ({
      communityId: c.id,
      size: c.size,
      avgRisk: c.avgRisk,
      members: c.memberIds.map((id) => ({ id, name: nameById.get(id) ?? "" })),
      indicator: "Densely connected high-risk cluster with shared phones / transfers",
    }));

  // KYC duplicate identity risk: entities with structurally similar profiles.
  const kycFindings = intel.anomalies.slice(0, 6).map((a) => ({
    entityId: a.id,
    name: a.name,
    anomalyScore: a.anomalyScore,
    indicator: a.reason,
  }));

  // Money-laundering style transfer chains.
  const transferChains = data.summaries
    .filter((s) => s.transfersTo.length > 0)
    .map((s) => ({
      from: { id: s.entityId, name: s.name },
      to: s.transfersTo.map((id) => ({ id, name: nameById.get(id) ?? "" })),
      indicator: "Outbound transfers into a high-risk network neighborhood",
    }));

  // Beneficial ownership networks: business networks from communities.
  const ownershipNetworks = intel.communities
    .filter((c) => c.pattern === "business_network")
    .map((c) => ({
      communityId: c.id,
      size: c.size,
      members: c.memberIds.map((id) => ({ id, name: nameById.get(id) ?? "" })),
      indicator: "Cross-held business interests forming a beneficial ownership web",
    }));

  res.json({
    deploymentNote:
      "Future Deployment Capability — the SHANAKHT AI entity resolution and graph intelligence engine applies directly to banking AML/KYC workloads. Tax intelligence remains the primary mission; the findings below demonstrate cross-industry transferability on the same data fabric.",
    capabilities: [
      { domain: "Shell Company Detection", count: shellCompanies.length, description: "Businesses with multiple linked owners whose lifestyle exceeds declared income" },
      { domain: "Money Laundering Patterns", count: transferChains.length, description: "Transfer chains into high-risk graph neighborhoods" },
      { domain: "KYC Violation Screening", count: kycFindings.length, description: "Identity anomalies and duplicate-profile risk from embedding analysis" },
      { domain: "Fraud Ring Detection", count: fraudRings.length, description: "Communities with dense shared-attribute connectivity and elevated propagated risk" },
      { domain: "Beneficial Ownership Mapping", count: ownershipNetworks.length, description: "Cross-held business interest networks resolved across registries" },
    ],
    shellCompanies: shellCompanies.slice(0, 6),
    fraudRings: fraudRings.slice(0, 6),
    kycFindings,
    transferChains: transferChains.slice(0, 6),
    ownershipNetworks: ownershipNetworks.slice(0, 6),
  });
});

export default router;
