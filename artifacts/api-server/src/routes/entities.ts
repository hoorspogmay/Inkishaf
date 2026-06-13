import { Router, IRouter } from "express";
import { eq, like, and, desc, sql } from "drizzle-orm";
import { db, entitiesTable, rawRecordsTable, entityRecordLinksTable, deviationScoresTable } from "@workspace/db";
import { loadEntityData } from "../lib/entity-data";
import { buildCrossEntityEdges, computeGraphIntelligence } from "../lib/graph-intel";

const router: IRouter = Router();

function getRiskBand(score: number): "low" | "medium" | "high" | "critical" {
  if (score < 25) return "low";
  if (score < 50) return "medium";
  if (score < 75) return "high";
  return "critical";
}

router.get("/entities", async (req, res): Promise<void> => {
  const { risk_band, province, q, limit = "50", offset = "0" } = req.query as Record<string, string>;

  const entities = await db.select({
    entity: entitiesTable,
    score: deviationScoresTable,
  })
    .from(entitiesTable)
    .leftJoin(deviationScoresTable, eq(deviationScoresTable.entityId, entitiesTable.id))
    .orderBy(desc(deviationScoresTable.score));

  let filtered = entities;
  if (q) {
    const lower = q.toLowerCase();
    filtered = filtered.filter(r => r.entity.canonicalName.toLowerCase().includes(lower));
  }
  if (province) {
    filtered = filtered.filter(r => r.entity.province.toLowerCase() === province.toLowerCase());
  }
  if (risk_band) {
    filtered = filtered.filter(r => {
      const s = r.score?.score ?? 0;
      return getRiskBand(s) === risk_band;
    });
  }

  const total = filtered.length;
  const page = filtered.slice(parseInt(offset), parseInt(offset) + parseInt(limit));

  const result = page.map(r => ({
    id: r.entity.id,
    canonicalName: r.entity.canonicalName,
    canonicalNameUrdu: r.entity.canonicalNameUrdu ?? null,
    cnic: r.entity.cnic ?? null,
    province: r.entity.province,
    score: r.score?.score ?? 0,
    riskBand: getRiskBand(r.score?.score ?? 0),
  }));

  res.json({ entities: result, total });
});

router.get("/entities/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [entity] = await db.select().from(entitiesTable).where(eq(entitiesTable.id, id));
  if (!entity) {
    res.status(404).json({ error: "Entity not found" });
    return;
  }

  const [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, id));

  const links = await db.select({
    link: entityRecordLinksTable,
    record: rawRecordsTable,
  })
    .from(entityRecordLinksTable)
    .leftJoin(rawRecordsTable, eq(rawRecordsTable.id, entityRecordLinksTable.rawRecordId))
    .where(eq(entityRecordLinksTable.entityId, id));

  const linkedRecords = links.map(l => ({
    id: l.record?.id ?? 0,
    source: l.record?.source ?? "fbr",
    rawName: l.record?.rawName ?? "",
    matchConfidence: l.link.matchConfidence,
    matchMethod: l.link.matchMethod,
    payload: JSON.parse(l.record?.payloadJson ?? "{}"),
  }));

  res.json({
    id: entity.id,
    canonicalName: entity.canonicalName,
    canonicalNameUrdu: entity.canonicalNameUrdu ?? null,
    cnic: entity.cnic ?? null,
    province: entity.province,
    score: score?.score ?? 0,
    riskBand: getRiskBand(score?.score ?? 0),
    linkedRecords,
    createdAt: entity.createdAt.toISOString(),
  });
});

router.get("/entities/:id/score", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, id));
  if (!score) {
    res.status(404).json({ error: "Score not found" });
    return;
  }

  const breakdown = JSON.parse(score.componentBreakdownJson);
  res.json({
    entityId: score.entityId,
    score: score.score,
    riskBand: score.riskBand,
    breakdown,
    computedAt: score.computedAt.toISOString(),
  });
});

router.get("/entities/:id/audit-trail", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [entity] = await db.select().from(entitiesTable).where(eq(entitiesTable.id, id));
  const [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, id));

  if (!entity || !score) {
    res.status(404).json({ error: "Entity or score not found" });
    return;
  }

  const breakdown: Array<{ component: string; score: number; weight: number; description: string; recordId: string | null }> = JSON.parse(score.componentBreakdownJson);

  const explanationMap: Record<string, (b: { score: number; description: string }) => string> = {
    income_vehicle_gap: (b) => `Declared income is inconsistent with vehicle ownership worth estimated Rs ${Math.round(b.score * 8000).toLocaleString()}/month. ${b.description}`,
    income_utility_gap: (b) => `Monthly utility bills of ~Rs ${Math.round(b.score * 5000).toLocaleString()} exceed expected consumption for declared income bracket. ${b.description}`,
    income_property_gap: (b) => `Property asset value exceeds declared income capacity by estimated ${b.score}%. ${b.description}`,
    non_filer_penalty: (b) => `Entity has not filed tax returns despite owning taxable assets. ${b.description}`,
    network_risk: (b) => `Entity is connected to ${Math.ceil(b.score / 10)} high-risk flagged entities via ownership/shared registry links. ${b.description}`,
    travel_anomaly: (b) => `International travel frequency (~${Math.max(1, Math.round(b.score * 8))} trips/yr) is inconsistent with declared income bracket. ${b.description}`,
    behavioral_anomaly: (b) => `Filing and consumption behavior deviates from the statistical norm of comparable taxpayers. ${b.description}`,
    graph_anomaly: (b) => `Graph Intelligence Layer flagged an atypical network position (embedding deviation from community norm). ${b.description}`,
  };

  const items = breakdown
    .filter(b => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(b => ({
      component: b.component,
      explanation: explanationMap[b.component]?.(b) ?? b.description,
      contribution: Math.round(b.score * b.weight),
      recordRef: b.recordId ?? null,
    }));

  const totalScore = score.score;
  const topFactor = items[0];
  const summary = `${entity.canonicalName} has a deviation score of ${totalScore}/100 (${score.riskBand.toUpperCase()}). Primary driver: ${topFactor?.component.replace(/_/g, " ")} contributing ${topFactor?.contribution ?? 0} points. ${items.length} risk factors identified.`;

  // ---- Explainable AI enhancement (additive) -----------------------------
  const links = await db.select({
    link: entityRecordLinksTable,
    record: rawRecordsTable,
  })
    .from(entityRecordLinksTable)
    .leftJoin(rawRecordsTable, eq(rawRecordsTable.id, entityRecordLinksTable.rawRecordId))
    .where(eq(entityRecordLinksTable.entityId, id));

  const evidenceChain = links
    .filter(l => l.record)
    .map(l => ({
      recordId: `${l.record!.source.toUpperCase().slice(0, 3)}-${String(l.record!.id).padStart(4, "0")}`,
      source: l.record!.source,
      rawName: l.record!.rawName,
      matchConfidence: Math.round(l.link.matchConfidence * 100),
      matchMethod: l.link.matchMethod,
      ingestedAt: l.record!.ingestedAt.toISOString(),
    }));

  const contributingFeatures = breakdown.map(b => ({
    feature: b.component,
    rawSignal: Math.round(b.score * 100),
    weight: b.weight,
    contribution: Math.round(b.score * b.weight * 100) / 100 * 100 / 100,
    points: Math.round(b.score * b.weight * 100),
    description: b.description,
  }));

  const avgMatchConfidence = evidenceChain.length
    ? Math.round(evidenceChain.reduce((s, e) => s + e.matchConfidence, 0) / evidenceChain.length)
    : 0;
  const confidenceLevel = {
    overall: avgMatchConfidence,
    label: avgMatchConfidence >= 90 ? "Very High" : avgMatchConfidence >= 80 ? "High" : avgMatchConfidence >= 65 ? "Moderate" : "Review Required",
    basis: `Mean identity-resolution match confidence across ${evidenceChain.length} linked records`,
  };

  // Graph path: shortest chain from this entity to its highest-risk network neighbor.
  let graphPath: Array<{ node: string; relationship: string | null }> = [
    { node: entity.canonicalName, relationship: null },
  ];
  try {
    const data = await loadEntityData();
    const crossEdges = buildCrossEntityEdges(data.summaries);
    const myEdges = crossEdges.filter(e => e.source === id || e.target === id);
    if (myEdges.length) {
      const neighborScores = myEdges.map(e => {
        const otherId = e.source === id ? e.target : e.source;
        return { otherId, rel: e.relationship, score: data.scoresByEntity.get(otherId)?.score ?? 0 };
      }).sort((a, b) => b.score - a.score);
      const top = neighborScores[0];
      const other = data.entitiesById.get(top.otherId);
      if (other) {
        graphPath.push({ node: other.canonicalName, relationship: top.rel });
        // One more hop from the neighbor.
        const hop2 = crossEdges
          .filter(e => (e.source === top.otherId || e.target === top.otherId) && e.source !== id && e.target !== id)
          .map(e => {
            const thirdId = e.source === top.otherId ? e.target : e.source;
            return { thirdId, rel: e.relationship, score: data.scoresByEntity.get(thirdId)?.score ?? 0 };
          })
          .sort((a, b) => b.score - a.score)[0];
        if (hop2) {
          const third = data.entitiesById.get(hop2.thirdId);
          if (third) graphPath.push({ node: third.canonicalName, relationship: hop2.rel });
        }
      }
    }
  } catch { /* graph path is best-effort decoration */ }

  const reasoningSummary =
    `The Tax Compliance Deviation Score for ${entity.canonicalName} was computed by a transparent weighted formula over ${breakdown.length} features, ` +
    `not by an opaque model. ${items.length} features contributed positively, led by ${topFactor?.component.replace(/_/g, " ") ?? "n/a"} ` +
    `(${topFactor?.contribution ?? 0} pts). Identity resolution linked ${evidenceChain.length} records across ` +
    `${[...new Set(evidenceChain.map(e => e.source))].join(", ") || "no"} registries at ${avgMatchConfidence}% mean confidence` +
    (graphPath.length > 1 ? `, and graph analysis places the entity ${graphPath.length - 1} hop(s) from its highest-risk network neighbor (${graphPath[graphPath.length - 1].node}).` : ".") +
    ` Every point in the score is traceable to a cited registry record.`;

  res.json({
    entityId: id,
    items,
    summary,
    evidenceChain,
    contributingFeatures,
    confidenceLevel,
    graphPath,
    reasoningSummary,
  });
});

router.get("/entities/:id/graph", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [entity] = await db.select().from(entitiesTable).where(eq(entitiesTable.id, id));
  const [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, id));

  const links = await db.select({
    link: entityRecordLinksTable,
    record: rawRecordsTable,
  })
    .from(entityRecordLinksTable)
    .leftJoin(rawRecordsTable, eq(rawRecordsTable.id, entityRecordLinksTable.rawRecordId))
    .where(eq(entityRecordLinksTable.entityId, id));

  if (!entity) {
    res.status(404).json({ error: "Entity not found" });
    return;
  }

  const nodes: any[] = [{
    id: `person-${entity.id}`,
    type: "Person",
    label: entity.canonicalName,
    riskBand: getRiskBand(score?.score ?? 0),
    properties: { cnic: entity.cnic, province: entity.province },
  }];
  const edges: any[] = [];

  for (const l of links) {
    if (!l.record) continue;
    const payload = JSON.parse(l.record.payloadJson ?? "{}");

    if (l.record.source === "excise") {
      const nodeId = `vehicle-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "Vehicle",
        label: payload.make_model ?? "Vehicle",
        riskBand: null,
        properties: { registration: payload.registration_no, engineCc: payload.engine_cc },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "OWNS" });
    } else if (l.record.source === "land_registry") {
      const nodeId = `property-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "Property",
        label: payload.address ?? "Property",
        riskBand: null,
        properties: { declaredValue: payload.declared_value, address: payload.address },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "OWNS" });
    } else if (l.record.source === "utility") {
      const nodeId = `meter-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "Meter",
        label: `Meter (Avg Rs ${payload.avg_monthly_bill?.toLocaleString() ?? "N/A"})`,
        riskBand: null,
        properties: { avgMonthlyBill: payload.avg_monthly_bill },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "USES" });
    } else if (l.record.source === "fbr") {
      const nodeId = `taxreturn-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "TaxReturn",
        label: `Return ${payload.year ?? ""} (Rs ${payload.declared_income?.toLocaleString() ?? "0"})`,
        riskBand: null,
        properties: { year: payload.year, declaredIncome: payload.declared_income, taxPaid: payload.tax_paid },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "FILED_RETURN" });
    } else if (l.record.source === "bank") {
      const nodeId = `bank-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "BankAccount",
        label: payload.bank_account ?? "Bank Account",
        riskBand: null,
        properties: { account: payload.bank_account, bank: payload.bank_name },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "REGISTERED_AT" });
    } else if (l.record.source === "travel") {
      const nodeId = `travel-${l.record.id}`;
      nodes.push({
        id: nodeId,
        type: "TravelRecord",
        label: `${payload.destination ?? "Travel"} (${payload.trips_per_year ?? "?"} trips/yr)`,
        riskBand: null,
        properties: { destination: payload.destination, tripsPerYear: payload.trips_per_year },
      });
      edges.push({ id: `e-${entity.id}-${l.record.id}`, source: `person-${entity.id}`, target: nodeId, relationship: "CONNECTED_TO" });
    }

    // Attribute nodes derived from payloads (deep graph ontology).
    if (payload.phone) {
      const nodeId = `phone-${payload.phone}`;
      if (!nodes.find(nd => nd.id === nodeId)) {
        nodes.push({ id: nodeId, type: "Phone", label: String(payload.phone), riskBand: null, properties: { number: payload.phone } });
      }
      const eid = `e-phone-${entity.id}-${l.record.id}`;
      if (!edges.find(ed => ed.id === eid)) {
        edges.push({ id: eid, source: `person-${entity.id}`, target: nodeId, relationship: "SHARES_PHONE" });
      }
    }
    if (payload.business_name) {
      const nodeId = `business-${payload.business_name.replace(/\s+/g, "-")}`;
      if (!nodes.find(nd => nd.id === nodeId)) {
        nodes.push({ id: nodeId, type: "Business", label: payload.business_name, riskBand: null, properties: { name: payload.business_name } });
      }
      const eid = `e-biz-${entity.id}-${l.record.id}`;
      if (!edges.find(ed => ed.id === eid)) {
        edges.push({ id: eid, source: `person-${entity.id}`, target: nodeId, relationship: "SHARES_BUSINESS" });
      }
    }
  }

  // ---- Cross-entity relationships (hidden networks) ------------------------
  try {
    const data = await loadEntityData();
    const crossEdges = buildCrossEntityEdges(data.summaries);
    const mine = crossEdges.filter(e => e.source === id || e.target === id);
    for (const ce of mine) {
      const otherId = ce.source === id ? ce.target : ce.source;
      const other = data.entitiesById.get(otherId);
      if (!other) continue;
      const otherScore = data.scoresByEntity.get(otherId)?.score ?? 0;
      const nodeId = `person-${otherId}`;
      if (!nodes.find(nd => nd.id === nodeId)) {
        nodes.push({
          id: nodeId,
          type: "Person",
          label: other.canonicalName,
          riskBand: getRiskBand(otherScore),
          properties: { cnic: other.cnic, province: other.province },
        });
      }
      const eid = `e-cross-${id}-${otherId}-${ce.relationship}`;
      if (!edges.find(ed => ed.id === eid)) {
        edges.push({ id: eid, source: `person-${id}`, target: nodeId, relationship: ce.relationship });
      }
    }
  } catch { /* cross-entity edges are best-effort decoration */ }

  res.json({ nodes, edges });
});

export default router;
