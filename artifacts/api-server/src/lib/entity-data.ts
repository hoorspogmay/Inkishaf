/**
 * SHANAKHT AI — shared loaders that project the existing Postgres tables
 * (entities, raw_records, entity_record_links, deviation_scores) into the
 * inputs needed by the Entity Resolution Engine and Graph Intelligence Layer.
 *
 * No schema changes — richer attributes (phones, businesses, bank accounts,
 * travel, family groups) live inside raw_records.payload_json exactly as the
 * original architecture intended.
 */
import { eq } from "drizzle-orm";
import {
  db,
  entitiesTable,
  rawRecordsTable,
  entityRecordLinksTable,
  deviationScoresTable,
} from "@workspace/db";
import type { EntityPayloadSummary } from "./graph-intel";
import type { ResolutionRecord } from "./resolution";

export interface LoadedEntityData {
  summaries: EntityPayloadSummary[];
  resolutionRecords: ResolutionRecord[];
  /** raw record id → resolved entity id (ground truth from linkage table). */
  groundTruth: Map<number, number>;
  entitiesById: Map<number, { id: number; canonicalName: string; canonicalNameUrdu: string | null; province: string; cnic: string | null }>;
  scoresByEntity: Map<number, { score: number; riskBand: string; breakdown: any[] }>;
  recordsByEntity: Map<number, Array<{ id: number; source: string; rawName: string; payload: any; matchConfidence: number; matchMethod: string }>>;
}

export async function loadEntityData(): Promise<LoadedEntityData> {
  const [entities, scores, links, records] = await Promise.all([
    db.select().from(entitiesTable),
    db.select().from(deviationScoresTable),
    db.select().from(entityRecordLinksTable),
    db.select().from(rawRecordsTable),
  ]);

  const recordById = new Map(records.map((r) => [r.id, r]));
  const scoreByEntity = new Map(scores.map((s) => [s.entityId, s]));

  const groundTruth = new Map<number, number>();
  const recordsByEntity = new Map<number, Array<{ id: number; source: string; rawName: string; payload: any; matchConfidence: number; matchMethod: string }>>();

  for (const link of links) {
    groundTruth.set(link.rawRecordId, link.entityId);
    const rec = recordById.get(link.rawRecordId);
    if (!rec) continue;
    if (!recordsByEntity.has(link.entityId)) recordsByEntity.set(link.entityId, []);
    let payload: any = {};
    try { payload = JSON.parse(rec.payloadJson); } catch { /* tolerate */ }
    recordsByEntity.get(link.entityId)!.push({
      id: rec.id,
      source: rec.source,
      rawName: rec.rawName,
      payload,
      matchConfidence: link.matchConfidence,
      matchMethod: link.matchMethod,
    });
  }

  const summaries: EntityPayloadSummary[] = entities.map((e) => {
    const recs = recordsByEntity.get(e.id) ?? [];
    const phones = new Set<string>();
    const addresses = new Set<string>();
    const businesses = new Set<string>();
    const bankAccounts = new Set<string>();
    let familyGroup: number | null = null;
    const transfersTo: number[] = [];

    for (const r of recs) {
      const p = r.payload ?? {};
      if (p.phone) phones.add(String(p.phone));
      if (p.address) addresses.add(String(p.address));
      if (p.business_name) businesses.add(String(p.business_name));
      if (p.bank_account) bankAccounts.add(String(p.bank_account));
      if (typeof p.family_group === "number") familyGroup = p.family_group;
      if (Array.isArray(p.transfers_to_entity_ids)) {
        for (const t of p.transfers_to_entity_ids) {
          if (typeof t === "number") transfersTo.push(t);
        }
      }
      // ---- Synthetic graph connectivity from CSV fields ----
      // City → shared address cluster (links people in same city)
      const city = (p.City || p.city || "").toString().trim().toLowerCase();
      if (city) addresses.add(`city:${city}`);
      // Occupation → shared business network
      const occ = (p.Occupation || p.occupation || "").toString().trim().toLowerCase();
      if (occ) businesses.add(`occ:${occ}`);
      // Vehicle_Make_Model → shared vehicle dealer / registration cluster
      const make = (p.Vehicle_Make_Model || "").toString().trim().toLowerCase();
      if (make) businesses.add(`vehicle:${make}`);
    }

    return {
      entityId: e.id,
      name: e.canonicalName,
      province: e.province,
      baseScore: scoreByEntity.get(e.id)?.score ?? 0,
      phones: [...phones],
      addresses: [...addresses],
      businesses: [...businesses],
      bankAccounts: [...bankAccounts],
      familyGroup,
      transfersTo,
    };
  });

  const resolutionRecords: ResolutionRecord[] = records.map((r) => {
    let payload: any = {};
    try { payload = JSON.parse(r.payloadJson); } catch { /* tolerate */ }
    return {
      id: r.id,
      source: r.source,
      rawName: r.rawName,
      cnicFragment: r.cnicFragment ?? null,
      address: payload.address ?? null,
      phone: payload.phone ? String(payload.phone) : null,
    };
  });

  return {
    summaries,
    resolutionRecords,
    groundTruth,
    entitiesById: new Map(entities.map((e) => [e.id, {
      id: e.id,
      canonicalName: e.canonicalName,
      canonicalNameUrdu: e.canonicalNameUrdu ?? null,
      province: e.province,
      cnic: e.cnic ?? null,
    }])),
    scoresByEntity: new Map(scores.map((s) => {
      let breakdown: any[] = [];
      try { breakdown = JSON.parse(s.componentBreakdownJson); } catch { /* tolerate */ }
      return [s.entityId, { score: s.score, riskBand: s.riskBand, breakdown }];
    })),
    recordsByEntity,
  };
}
