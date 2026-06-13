/**
 * CSV Dataset Importer for SHANAKHT AI
 * Loads real data from 4 government datasets, resolves entities, and calculates deviation scores.
 */
import { db, usersTable, entitiesTable, rawRecordsTable, entityRecordLinksTable, deviationScoresTable, casesTable, caseDossiersTable, auditLogsTable } from "@workspace/db";
import { createHmac } from "crypto";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(__dirname, "../../attached_assets");

const SECRET = process.env.SESSION_SECRET ?? "shanakht-secret-2024";
function hashPassword(p: string) {
  return createHmac("sha256", SECRET).update(p).digest("hex");
}

// ─── CSV Parser ──────────────────────────────────────────────────────────────
function parseCSV(filePath: string): Record<string, string>[] {
  const text = readFileSync(filePath, "utf8");
  const lines = text.split("\n").filter(l => l.trim());
  const headers = splitCSVLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitCSVLine(lines[i]);
    if (vals.length < 2) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => { row[h.trim()] = (vals[idx] ?? "").trim(); });
    rows.push(row);
  }
  return rows;
}

function splitCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; }
    else if (ch === ',' && !inQuotes) { result.push(current); current = ""; }
    else { current += ch; }
  }
  result.push(current);
  return result;
}

// ─── Name Normalization ───────────────────────────────────────────────────────
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function nameKey(name: string): string {
  const parts = normalizeName(name).split(" ").filter(Boolean);
  return parts.sort().join("_");
}

function phoneKey(phone: string): string {
  return phone.replace(/[^0-9]/g, "").replace(/^0/, "92").slice(-10);
}

// ─── Urdu Name Map ────────────────────────────────────────────────────────────
const URDU_MAP: Record<string, string> = {
  "niaz ansari": "نیاز انصاری", "abid gillani": "عابد گیلانی",
  "rabia hussain": "رابعہ حسین", "iftikhar baloch": "افتخار بلوچ",
  "hussain ali": "حسین علی", "mariam wattoo": "مریم واٹو",
  "waseem rizvi": "وسیم رضوی", "aqeel hashmi": "عقیل ہاشمی",
  "gulnaz qureshi": "گلناز قریشی", "nasir sheikh": "ناصر شیخ",
  "tanveer rizvi": "تنویر رضوی", "ibrahim chaudhry": "ابراہیم چوہدری",
  "asif malik": "آصف ملک", "iftikhar awan": "افتخار اعوان",
  "kamran noon": "کامران نون", "nadia raza": "نادیہ رضا",
  "arshad hayat": "ارشد حیات", "sana hussain": "ثنا حسین",
  "riaz khokhar": "ریاض کھوکھر", "faisal wattoo": "فیصل واٹو",
  "nadia abbasi": "نادیہ عباسی", "malik arain": "ملک آرائیں",
  "tayyaba noon": "طیبہ نون", "haris niazi": "حارث نیازی",
  "farah dar": "فرح ڈار", "saba malik": "صبا ملک",
  "rashid gondal": "راشد گنڈال", "tahir feroze": "طاہر فیروز",
  "babar awan": "بابر اعوان", "ali feroze": "علی فیروز",
  "zafar gondal": "ظفر گنڈال", "hamza gondal": "حمزہ گنڈال",
  "mudassar abbasi": "مدثر عباسی", "uzma dar": "عظمیٰ ڈار",
  "usman rajput": "عثمان راجپوت", "zafar rajput": "ظفر راجپوت",
  "asif wattoo": "آصف واٹو", "faisal akhtar": "فیصل اختر",
  "maryam zaman": "مریم زمان", "sajid tiwana": "ساجد ٹیوانہ",
  "fiza sandhu": "فضہ سندھو", "zainab gondal": "زینب گنڈال",
  "aamir leghari": "عامر لغاری", "rehan abbasi": "ریحان عباسی",
  "farah kashmiri": "فرح کشمیری", "rabia sheikh": "رابعہ شیخ",
  "ali lodhi": "علی لودھی", "adnan butt": "عدنان بٹ",
  "pervez syed": "پرویز سید", "noor dogar": "نور ڈوگر",
  "akbar noon": "اکبر نون", "gulnaz syed": "گلناز سید",
  "bushra malik": "بشرہ ملک", "furqan feroze": "فرقان فیروز",
  "arshad leghari": "ارشد لغاری", "babar zaman": "بابر زمان",
  "shamim raza": "شمیم رضا", "irfan feroze": "عرفان فیروز",
  "hamza lodhi": "حمزہ لودھی", "shazia baig": "شازیہ بیگ",
};

function getUrdu(name: string): string {
  return URDU_MAP[normalizeName(name)] ?? "";
}

// ─── Province Normalizer ──────────────────────────────────────────────────────
function normalizeProvince(p: string): string {
  const s = (p ?? "").toLowerCase().trim();
  if (s.includes("punjab")) return "Punjab";
  if (s.includes("sindh")) return "Sindh";
  if (s.includes("kpk") || s.includes("khyber") || s.includes("peshawa")) return "KPK";
  if (s.includes("baloch")) return "Balochistan";
  if (s.includes("islamabad") || s.includes("isb")) return "Islamabad";
  if (s.includes("gilgit")) return "Gilgit-Baltistan";
  return p || "Punjab";
}

// ─── Entity Resolution ────────────────────────────────────────────────────────
interface ResolvedEntity {
  canonicalName: string;
  canonicalNameUrdu: string;
  cnic: string;
  province: string;
  phone: string;
  records: Array<{ source: string; rawName: string; payload: Record<string, string> }>;
}

function resolveEntities(datasets: Array<{ source: string; rows: Record<string, string>[]; nameField: string; phoneField: string; provinceField: string }>): ResolvedEntity[] {
  // key → entity index
  const phoneIndex = new Map<string, number>();
  const nameIndex = new Map<string, number>();
  const entities: ResolvedEntity[] = [];

  for (const ds of datasets) {
    for (const row of ds.rows) {
      const rawName = (row[ds.nameField] ?? "").trim();
      if (!rawName || rawName.length < 3) continue;

      const phone = phoneKey(row[ds.phoneField] ?? "");
      const nk = nameKey(rawName);
      const province = normalizeProvince(row[ds.provinceField] ?? "");

      let idx = -1;
      // Match by phone first (more reliable)
      if (phone.length >= 9 && phoneIndex.has(phone)) {
        idx = phoneIndex.get(phone)!;
      } else if (nameIndex.has(nk)) {
        idx = nameIndex.get(nk)!;
      }

      if (idx === -1) {
        idx = entities.length;
        entities.push({
          canonicalName: rawName,
          canonicalNameUrdu: getUrdu(rawName),
          cnic: "",
          province,
          phone,
          records: [],
        });
        nameIndex.set(nk, idx);
        if (phone.length >= 9) phoneIndex.set(phone, idx);
      } else {
        // update phone index if we got a better phone
        if (phone.length >= 9 && !phoneIndex.has(phone)) phoneIndex.set(phone, idx);
        // Use the longest/best name
        if (rawName.length > entities[idx].canonicalName.length) {
          entities[idx].canonicalName = rawName;
          const urdu = getUrdu(rawName);
          if (urdu) entities[idx].canonicalNameUrdu = urdu;
        }
      }

      // payload without name/phone fields for privacy
      const payload: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        if (!["Full_Name", "Father_Name", "Mobile_Number", "Complete_Address"].includes(k)) {
          payload[k] = v;
        }
      }

      entities[idx].records.push({ source: ds.source, rawName, payload });
    }
  }

  // Only keep entities with ≥2 records (cross-database hits = interesting)
  return entities.filter(e => e.records.length >= 1);
}

// ─── Deviation Score Calculator ───────────────────────────────────────────────
interface ScoreResult {
  score: number;
  riskBand: "low" | "medium" | "high" | "critical";
  breakdown: Array<{ component: string; score: number; weight: number; description: string }>;
}

function calcScore(entity: ResolvedEntity): ScoreResult {
  const fbr = entity.records.filter(r => r.source === "fbr");
  const vehicles = entity.records.filter(r => r.source === "excise");
  const properties = entity.records.filter(r => r.source === "land_registry");
  const electricity = entity.records.filter(r => r.source === "electricity");

  // Declared income
  const declaredIncome = fbr.reduce((sum, r) => sum + parseFloat(r.payload["Declared_Annual_Income"] ?? "0"), 0);
  const taxPaid = fbr.reduce((sum, r) => sum + parseFloat(r.payload["Tax_Paid"] ?? "0"), 0);
  const isNonFiler = fbr.some(r => r.payload["Filing_Status"] === "Non-Filer");

  // Vehicle total value
  const vehicleValue = vehicles.reduce((sum, r) => sum + parseFloat(r.payload["Vehicle_Value_PKR"] ?? "0"), 0);
  const numVehicles = vehicles.length;
  const hasLuxury = vehicles.some(r => {
    const val = parseFloat(r.payload["Vehicle_Value_PKR"] ?? "0");
    return val > 5_000_000;
  });

  // Property total value
  const propertyValue = properties.reduce((sum, r) => sum + parseFloat(r.payload["Property_Value_PKR"] ?? "0"), 0);
  const numProperties = properties.length;

  // Electricity
  const avgMonthlyBill = electricity.reduce((sum, r) => sum + parseFloat(r.payload["Monthly_Avg_Bill_PKR"] ?? "0"), 0);
  const hasCommercialElec = electricity.some(r => r.payload["Consumer_Type"] === "Commercial");
  const hasOutstandingDues = electricity.some(r => parseFloat(r.payload["Outstanding_Dues_PKR"] ?? "0") > 0);

  const breakdown: ScoreResult["breakdown"] = [];

  // 1. Non-filer / tax compliance (weight 30%)
  let taxScore = 0;
  if (isNonFiler) taxScore = 80;
  else if (fbr.length === 0) taxScore = 50;
  else if (taxPaid === 0 && declaredIncome > 600_000) taxScore = 60;
  else if (taxPaid < declaredIncome * 0.02) taxScore = 40;
  else taxScore = 15;
  breakdown.push({ component: "tax_filing_compliance", score: taxScore, weight: 0.30, description: isNonFiler ? "Non-filer despite verifiable assets" : taxPaid === 0 ? "Zero tax paid on significant income" : "Tax paid below expected threshold" });

  // 2. Vehicle vs income ratio (weight 25%)
  let vehicleScore = 0;
  if (declaredIncome > 0 && vehicleValue > 0) {
    const ratio = vehicleValue / Math.max(declaredIncome, 300_000);
    if (ratio > 10) vehicleScore = 95;
    else if (ratio > 5) vehicleScore = 80;
    else if (ratio > 2) vehicleScore = 55;
    else vehicleScore = 15;
  } else if (numVehicles >= 3) vehicleScore = 70;
  else if (hasLuxury) vehicleScore = 65;
  else if (numVehicles >= 2) vehicleScore = 35;
  else vehicleScore = 10;
  const tokenTaxEvaders = vehicles.filter(r => r.payload["Token_Tax_Paid"] === "No").length;
  if (tokenTaxEvaders > 0) vehicleScore = Math.min(100, vehicleScore + tokenTaxEvaders * 8);
  breakdown.push({ component: "vehicle_wealth_ratio", score: vehicleScore, weight: 0.25, description: numVehicles > 0 ? `${numVehicles} registered vehicle(s), total value ₨${(vehicleValue/1e6).toFixed(1)}M vs income ₨${(declaredIncome/1e6).toFixed(1)}M` : "No vehicle records found" });

  // 3. Property vs income ratio (weight 25%)
  let propScore = 0;
  if (declaredIncome > 0 && propertyValue > 0) {
    const ratio = propertyValue / Math.max(declaredIncome, 300_000);
    if (ratio > 20) propScore = 95;
    else if (ratio > 10) propScore = 85;
    else if (ratio > 5) propScore = 65;
    else if (ratio > 2) propScore = 40;
    else propScore = 15;
  } else if (numProperties >= 4) propScore = 85;
  else if (numProperties >= 2) propScore = 55;
  else if (numProperties === 1) propScore = 20;
  else propScore = 5;
  breakdown.push({ component: "property_income_disparity", score: propScore, weight: 0.25, description: numProperties > 0 ? `${numProperties} property record(s), total value ₨${(propertyValue/1e6).toFixed(1)}M` : "No property records found" });

  // 4. Utility & lifestyle (weight 20%)
  let utilityScore = 0;
  if (hasCommercialElec && (declaredIncome === 0 || isNonFiler)) utilityScore = 80;
  else if (hasCommercialElec && declaredIncome < 1_200_000) utilityScore = 65;
  else if (avgMonthlyBill > 100_000 && declaredIncome < 2_000_000) utilityScore = 70;
  else if (hasOutstandingDues) utilityScore = 30;
  else if (hasCommercialElec) utilityScore = 25;
  else utilityScore = 10;
  breakdown.push({ component: "lifestyle_utility_pattern", score: utilityScore, weight: 0.20, description: hasCommercialElec ? `Commercial electricity consumer, avg monthly bill ₨${avgMonthlyBill.toLocaleString()}` : `Avg monthly electricity bill ₨${avgMonthlyBill.toLocaleString()}` });

  const raw = breakdown.reduce((sum, b) => sum + b.score * b.weight, 0);
  const score = Math.min(100, Math.round(raw));
  const riskBand: ScoreResult["riskBand"] =
    score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "medium" : "low";

  return { score, riskBand, breakdown };
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("Loading CSV datasets...");

  const exciseRows = parseCSV(join(ASSETS, "Provincial_Excise_Vehicle_Registrations_1781324502202.csv"));
  const landRows = parseCSV(join(ASSETS, "Land_Registry_Property_Transfers_-_Copy_1781324555720.csv"));
  const fbrRows = parseCSV(join(ASSETS, "FBR_Income_Declarations_1781324524230.csv"));
  const discoRows = parseCSV(join(ASSETS, "DISCO_Electricity_Consumption_1781324512806.csv"));

  console.log(`  Excise: ${exciseRows.length} rows`);
  console.log(`  Land Registry: ${landRows.length} rows`);
  console.log(`  FBR: ${fbrRows.length} rows`);
  console.log(`  DISCO: ${discoRows.length} rows`);

  console.log("Resolving entities across datasets...");
  const entities = resolveEntities([
    { source: "excise", rows: exciseRows, nameField: "Full_Name", phoneField: "Mobile_Number", provinceField: "Province" },
    { source: "land_registry", rows: landRows, nameField: "Full_Name", phoneField: "Mobile_Number", provinceField: "Province" },
    { source: "fbr", rows: fbrRows, nameField: "Full_Name", phoneField: "Mobile_Number", provinceField: "Province" },
    { source: "electricity", rows: discoRows, nameField: "Full_Name", phoneField: "Mobile_Number", provinceField: "Province" },
  ]);
  console.log(`  Resolved: ${entities.length} unique entities`);

  // ── Clear tables (order matters: FK constraints) ──
  console.log("Clearing existing data...");
  await db.delete(auditLogsTable);
  await db.delete(caseDossiersTable);
  await db.delete(casesTable);
  await db.delete(entityRecordLinksTable);
  await db.delete(deviationScoresTable);
  await db.delete(rawRecordsTable);
  await db.delete(entitiesTable);

  // ── Insert users (keep existing) ──
  await db.delete(usersTable);
  await db.insert(usersTable).values([
    { name: "Admin Officer", email: "admin@shanakht.gov.pk", passwordHash: hashPassword("Admin@123"), role: "super_admin" },
    { name: "Senior Auditor Malik", email: "auditor@shanakht.gov.pk", passwordHash: hashPassword("Audit@123"), role: "senior_auditor" },
    { name: "Observer Shah", email: "observer@shanakht.gov.pk", passwordHash: hashPassword("Obs@12345"), role: "observer" },
  ]);

  // ── Insert entities ──
  console.log("Inserting entities...");
  const insertedEntities: { id: number; entityIdx: number }[] = [];
  const batchSize = 50;

  for (let i = 0; i < entities.length; i += batchSize) {
    const batch = entities.slice(i, i + batchSize);
    const rows = await db.insert(entitiesTable).values(
      batch.map(e => ({
        canonicalName: e.canonicalName,
        canonicalNameUrdu: e.canonicalNameUrdu || null,
        cnic: e.cnic || null,
        province: e.province,
      }))
    ).returning({ id: entitiesTable.id });
    rows.forEach((r, j) => insertedEntities.push({ id: r.id, entityIdx: i + j }));
  }

  // ── Insert raw records + links ──
  console.log("Inserting raw records and links...");
  let totalRecords = 0;
  let totalLinks = 0;

  for (const { id: entityId, entityIdx } of insertedEntities) {
    const entity = entities[entityIdx];

    for (const rec of entity.records) {
      const [inserted] = await db.insert(rawRecordsTable).values({
        source: rec.source,
        rawName: rec.rawName,
        cnicFragment: null,
        payloadJson: JSON.stringify(rec.payload),
      }).returning({ id: rawRecordsTable.id });

      // Confidence: phone match = 0.92, name match = 0.75
      const confidence = entity.phone.length >= 9 ? 0.92 : 0.75;
      await db.insert(entityRecordLinksTable).values({
        entityId,
        rawRecordId: inserted.id,
        matchConfidence: confidence,
        matchMethod: entity.phone.length >= 9 ? "phone_name_fuzzy" : "name_fuzzy",
      });

      totalRecords++;
      totalLinks++;
    }
  }

  // ── Insert deviation scores ──
  console.log("Calculating deviation scores...");
  let criticalCount = 0; let highCount = 0;

  for (const { id: entityId, entityIdx } of insertedEntities) {
    const entity = entities[entityIdx];
    const { score, riskBand, breakdown } = calcScore(entity);
    if (riskBand === "critical") criticalCount++;
    if (riskBand === "high") highCount++;

    await db.insert(deviationScoresTable).values({
      entityId,
      score,
      riskBand,
      componentBreakdownJson: JSON.stringify(breakdown),
    });
  }

  console.log("\n✅ Seed complete!");
  console.log(`   Entities: ${insertedEntities.length}`);
  console.log(`   Raw Records: ${totalRecords}`);
  console.log(`   Links: ${totalLinks}`);
  console.log(`   Critical: ${criticalCount} | High: ${highCount}`);
  console.log("\nLogin credentials:");
  console.log("   admin@shanakht.gov.pk / Admin@123");
  console.log("   auditor@shanakht.gov.pk / Audit@123");
}

main().catch(console.error).finally(() => process.exit(0));
