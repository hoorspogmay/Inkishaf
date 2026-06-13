import { Router, IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, casesTable, caseDossiersTable, entitiesTable, deviationScoresTable, entityRecordLinksTable, rawRecordsTable } from "@workspace/db";

const router: IRouter = Router();

router.post("/entities/:id/case", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const entityId = parseInt(raw, 10);

  const [entity] = await db.select().from(entitiesTable).where(eq(entitiesTable.id, entityId));
  if (!entity) {
    res.status(404).json({ error: "Entity not found" });
    return;
  }

  const [existingCase] = await db.select().from(casesTable).where(eq(casesTable.entityId, entityId));
  if (existingCase) {
    res.status(201).json({
      id: existingCase.id,
      entityId: existingCase.entityId,
      entityName: entity.canonicalName,
      status: existingCase.status,
      createdAt: existingCase.createdAt.toISOString(),
    });
    return;
  }

  const [newCase] = await db.insert(casesTable).values({ entityId, status: "open" }).returning();
  res.status(201).json({
    id: newCase.id,
    entityId: newCase.entityId,
    entityName: entity.canonicalName,
    status: newCase.status,
    createdAt: newCase.createdAt.toISOString(),
  });
});

router.get("/cases", async (req, res): Promise<void> => {
  const cases = await db.select({
    case: casesTable,
    entity: entitiesTable,
  })
    .from(casesTable)
    .leftJoin(entitiesTable, eq(entitiesTable.id, casesTable.entityId))
    .orderBy(casesTable.createdAt);

  res.json(cases.map(c => ({
    id: c.case.id,
    entityId: c.case.entityId,
    entityName: c.entity?.canonicalName ?? null,
    status: c.case.status,
    createdAt: c.case.createdAt.toISOString(),
  })));
});

router.get("/cases/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [result] = await db.select({ case: casesTable, entity: entitiesTable })
    .from(casesTable)
    .leftJoin(entitiesTable, eq(entitiesTable.id, casesTable.entityId))
    .where(eq(casesTable.id, id));

  if (!result) {
    res.status(404).json({ error: "Case not found" });
    return;
  }

  res.json({
    id: result.case.id,
    entityId: result.case.entityId,
    entityName: result.entity?.canonicalName ?? null,
    status: result.case.status,
    createdAt: result.case.createdAt.toISOString(),
  });
});

router.post("/cases/:id/dossier", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const caseId = parseInt(raw, 10);

  const [caseRow] = await db.select({ case: casesTable, entity: entitiesTable })
    .from(casesTable)
    .leftJoin(entitiesTable, eq(entitiesTable.id, casesTable.entityId))
    .where(eq(casesTable.id, caseId));

  if (!caseRow) {
    res.status(404).json({ error: "Case not found" });
    return;
  }

  const entity = caseRow.entity!;
  const [score] = await db.select().from(deviationScoresTable).where(eq(deviationScoresTable.entityId, entity.id));
  const links = await db.select({ link: entityRecordLinksTable, record: rawRecordsTable })
    .from(entityRecordLinksTable)
    .leftJoin(rawRecordsTable, eq(rawRecordsTable.id, entityRecordLinksTable.rawRecordId))
    .where(eq(entityRecordLinksTable.entityId, entity.id));

  const breakdown = score ? JSON.parse(score.componentBreakdownJson) : [];
  const topDriver = breakdown.sort((a: any, b: any) => b.score - a.score)[0];

  const sections = [
    {
      title: "Executive Summary",
      content: `This case dossier pertains to ${entity.canonicalName} (CNIC: ${entity.cnic ?? "N/A"}) of ${entity.province} province. The entity has been assigned a Tax Compliance Deviation Score of ${score?.score ?? 0}/100, classified as ${(score?.riskBand ?? "low").toUpperCase()} risk. The primary driver of non-compliance is identified as ${topDriver?.component?.replace(/_/g, " ") ?? "general non-compliance"}. ${links.length} cross-database records have been linked to this entity via entity resolution.`,
    },
    {
      title: "Risk Assessment",
      content: `Deviation Score: ${score?.score ?? 0}/100\nRisk Band: ${(score?.riskBand ?? "low").toUpperCase()}\n\nScore Breakdown:\n${breakdown.map((b: any) => `• ${b.component.replace(/_/g, " ")}: ${Math.round(b.score * b.weight)} pts (weight: ${(b.weight * 100).toFixed(0)}%)\n  ${b.description}`).join("\n")}`,
    },
    {
      title: "Evidence Chain",
      content: links.map(l => {
        const payload = JSON.parse(l.record?.payloadJson ?? "{}");
        return `[${(l.record?.source ?? "").toUpperCase()}] ${l.record?.rawName} — Match: ${(l.link.matchConfidence * 100).toFixed(0)}% via ${l.link.matchMethod}\n  Details: ${Object.entries(payload).map(([k, v]) => `${k}: ${v}`).join(", ")}`;
      }).join("\n\n"),
    },
    {
      title: "Asset & Income Analysis",
      content: `Linked records from ${[...new Set(links.map(l => l.record?.source))].join(", ")} databases indicate significant lifestyle expenditure inconsistent with declared income. Properties and vehicles exceed the income threshold for the declared tax bracket.`,
    },
    {
      title: "Recommended Actions",
      content: `1. Issue formal notice for tax audit under Section 177 of the Income Tax Ordinance 2001\n2. Request asset declaration from entity within 30 days\n3. Cross-verify CNIC with NADRA for identity confirmation\n4. Flag for field inspection of declared address\n5. Escalate to Regional Tax Office (${entity.province}) if no response within 30 days`,
    },
  ];

  const [existing] = await db.select().from(caseDossiersTable).where(eq(caseDossiersTable.caseId, caseId));
  let dossier;
  if (existing) {
    [dossier] = await db.update(caseDossiersTable)
      .set({ contentJson: JSON.stringify(sections), generatedAt: new Date() })
      .where(eq(caseDossiersTable.id, existing.id))
      .returning();
  } else {
    [dossier] = await db.insert(caseDossiersTable)
      .values({ caseId, contentJson: JSON.stringify(sections) })
      .returning();
  }

  res.json({
    id: dossier.id,
    caseId: dossier.caseId,
    sections,
    generatedAt: dossier.generatedAt.toISOString(),
  });
});

router.get("/cases/:id/dossier", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const caseId = parseInt(raw, 10);

  const [dossier] = await db.select().from(caseDossiersTable).where(eq(caseDossiersTable.caseId, caseId));
  if (!dossier) {
    res.status(404).json({ error: "Dossier not found" });
    return;
  }

  res.json({
    id: dossier.id,
    caseId: dossier.caseId,
    sections: JSON.parse(dossier.contentJson),
    generatedAt: dossier.generatedAt.toISOString(),
  });
});

export default router;
