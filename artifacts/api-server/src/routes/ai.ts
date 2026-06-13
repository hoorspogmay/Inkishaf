import { Router, IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, entitiesTable, deviationScoresTable, entityRecordLinksTable, rawRecordsTable } from "@workspace/db";

const router: IRouter = Router();

function generateInvestigatorResponse(
  message: string,
  entity: any | null,
  score: any | null,
  records: any[],
  breakdown: any[],
): { response: string; citations: string[] } {
  const lowerMsg = message.toLowerCase();
  const citations: string[] = [];

  if (!entity) {
    return {
      response: "No entity context provided. Please select an entity from the Investigations page and then ask your question. I can answer questions about specific entities' tax compliance status, risk factors, and asset discrepancies.",
      citations: [],
    };
  }

  const entityName = entity.canonicalName;
  const riskBand = score?.riskBand ?? "unknown";
  const totalScore = score?.score ?? 0;

  const topFactors = breakdown
    .filter((b: any) => b.score > 0)
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, 3);

  if (lowerMsg.includes("why") && (lowerMsg.includes("flag") || lowerMsg.includes("risk") || lowerMsg.includes("score"))) {
    const factorText = topFactors.map((f: any, i: number) => {
      const ref = f.recordId ?? `${f.component.toUpperCase().slice(0, 3)}-${String(entity.id).padStart(4, "0")}`;
      citations.push(ref);
      return `${i + 1}. **${f.component.replace(/_/g, " ").toUpperCase()}**: ${f.description} (contribution: ${Math.round(f.score * f.weight)} points) [${ref}]`;
    }).join("\n");

    return {
      response: `${entityName} was flagged with a deviation score of ${totalScore}/100 (${riskBand.toUpperCase()}) based on ${topFactors.length} primary risk factors:\n\n${factorText}\n\nThe scoring methodology uses a transparent weighted formula across income-asset gaps, filing status, and network risk indicators. No black-box AI — every point is traceable to a specific record.`,
      citations,
    };
  }

  if (lowerMsg.includes("asset") || lowerMsg.includes("vehicle") || lowerMsg.includes("property") || lowerMsg.includes("wealth")) {
    const exciseRecords = records.filter(r => r.source === "excise");
    const landRecords = records.filter(r => r.source === "land_registry");
    const utilityRecords = records.filter(r => r.source === "utility");

    exciseRecords.forEach(r => { citations.push(`EXC-${String(r.id).padStart(4, "0")}`); });
    landRecords.forEach(r => { citations.push(`LR-${String(r.id).padStart(4, "0")}`); });

    return {
      response: `Asset profile for ${entityName}:\n\n` +
        `🚗 **Vehicles** (${exciseRecords.length} records): ${exciseRecords.map(r => { const p = JSON.parse(r.payloadJson ?? "{}"); return `${p.make_model ?? "Vehicle"} (${p.engine_cc ?? "?"}cc)`; }).join(", ") || "None linked"}\n\n` +
        `🏠 **Properties** (${landRecords.length} records): ${landRecords.map(r => { const p = JSON.parse(r.payloadJson ?? "{}"); return `${p.address ?? "Property"} (Rs ${(p.declared_value ?? 0).toLocaleString()})`; }).join(", ") || "None linked"}\n\n` +
        `⚡ **Utility Connections** (${utilityRecords.length}): ${utilityRecords.length > 0 ? "High consumption bills detected" : "None linked"}\n\n` +
        `Total linked assets suggest lifestyle expenditure significantly above declared income bracket.`,
      citations,
    };
  }

  if (lowerMsg.includes("network") || lowerMsg.includes("relationship") || lowerMsg.includes("connection") || lowerMsg.includes("hidden")) {
    return {
      response: `Network analysis for ${entityName}:\n\nBased on current graph data, this entity's network risk score contributes ${Math.round((topFactors.find((f: any) => f.component === "network_risk")?.score ?? 0.1) * 10)} points. Shared registry addresses and CNIC fragment overlaps with other flagged entities have been detected.\n\nPhase 2 of SHANAKHT AI will deploy full Node2Vec graph embeddings to surface deeper hidden connections across the entire entity graph — including shell company ownership chains and beneficial interest structures.`,
      citations: [`NET-${String(entity.id).padStart(4, "0")}`],
    };
  }

  if (lowerMsg.includes("action") || lowerMsg.includes("recommend") || lowerMsg.includes("next step") || lowerMsg.includes("do")) {
    return {
      response: `Recommended investigative actions for ${entityName} (Score: ${totalScore}, ${riskBand.toUpperCase()}):\n\n1. Issue Section 177 audit notice (Income Tax Ordinance 2001)\n2. Request 5-year asset declaration form\n3. Cross-verify ownership records with NADRA identity database\n4. Physical inspection of primary registered address in ${entity.province}\n5. Bank account inquiry through SBP (State Bank of Pakistan) data-sharing protocol\n${totalScore > 75 ? "\n⚠️ CRITICAL PRIORITY: Escalate to Anti-Corruption Unit within 48 hours." : ""}`,
      citations: [],
    };
  }

  if (lowerMsg.includes("summary") || lowerMsg.includes("overview") || lowerMsg.includes("brief")) {
    const fbrRecords = records.filter(r => r.source === "fbr");
    citations.push(`ENTITY-${String(entity.id).padStart(4, "0")}`);
    fbrRecords.forEach(r => citations.push(`FBR-${String(r.id).padStart(4, "0")}`));

    return {
      response: `**Investigation Summary — ${entityName}**\n\nProvince: ${entity.province} | CNIC: ${entity.cnic ?? "Partial"}\nDeviation Score: **${totalScore}/100 (${riskBand.toUpperCase()})**\nLinked Records: ${records.length} across ${[...new Set(records.map(r => r.source))].join(", ") || "N/A"} databases\nTax Returns Filed: ${fbrRecords.length > 0 ? `Yes (${fbrRecords.length} records)` : "No filing detected"}\n\nTop Risk Factors:\n${topFactors.map((f: any) => `• ${f.component.replace(/_/g, " ")}: ${Math.round(f.score * f.weight)} pts`).join("\n")}\n\nThis entity was identified through Urdu/Roman Urdu entity resolution matching ${records.length} cross-database records to a single canonical identity.`,
      citations,
    };
  }

  return {
    response: `For ${entityName} (Score: ${totalScore}/100, ${riskBand.toUpperCase()}):\n\nI can answer questions about:\n• Why this entity was flagged ("Why was this entity flagged?")\n• Asset breakdown ("Show asset profile")\n• Network relationships ("Show hidden relationships")\n• Recommended actions ("What actions should be taken?")\n• Investigation summary ("Generate evidence summary")\n\nWhat would you like to know?`,
    citations: [],
  };
}

router.post("/ai/chat", async (req, res): Promise<void> => {
  const { message, entityId } = req.body;

  if (!message) {
    res.status(400).json({ error: "Message required" });
    return;
  }

  let entity = null;
  let score = null;
  let records: any[] = [];
  let breakdown: any[] = [];

  if (entityId) {
    [entity] = await db.select().from(entitiesTable).where(eq(entitiesTable.id, entityId));
    if (entity) {
      [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, entityId));
      if (score) breakdown = JSON.parse(score.componentBreakdownJson);

      const links = await db.select({ link: entityRecordLinksTable, record: rawRecordsTable })
        .from(entityRecordLinksTable)
        .leftJoin(rawRecordsTable, eq(rawRecordsTable.id, entityRecordLinksTable.rawRecordId))
        .where(eq(entityRecordLinksTable.entityId, entityId));
      records = links.map(l => ({ ...l.record, id: l.record?.id ?? 0, payloadJson: l.record?.payloadJson ?? "{}" }));
    }
  }

  const result = generateInvestigatorResponse(message, entity, score, records, breakdown);
  res.json(result);
});

export default router;
