import { db, usersTable, entitiesTable, rawRecordsTable, entityRecordLinksTable, deviationScoresTable } from "@workspace/db";
import { createHmac } from "crypto";

const SECRET = process.env.SESSION_SECRET ?? "shanakht-secret-2024";
function hashPassword(password: string): string {
  return createHmac("sha256", SECRET).update(password).digest("hex");
}

const PROVINCES = ["Punjab", "Sindh", "KPK", "Balochistan", "Islamabad", "Gilgit-Baltistan"];

const ENTITY_NAMES = [
  { en: "Muhammad Tariq Butt", ur: "محمد طارق بٹ", cnic: "35201-1234567-1" },
  { en: "Asif Khan Niazi", ur: "آصف خان نیازی", cnic: "42301-7654321-3" },
  { en: "Rukhsana Perveen", ur: "رخسانہ پروین", cnic: "35401-2345678-2" },
  { en: "Abdul Rehman Siddiqui", ur: "عبدالرحمن صدیقی", cnic: "34201-3456789-5" },
  { en: "Nasreen Akhtar", ur: "نسرین اختر", cnic: "61101-4567890-4" },
  { en: "Zubair Hassan Qureshi", ur: "زبیر حسن قریشی", cnic: "42201-5678901-7" },
  { en: "Faisal Mahmood Chaudhry", ur: "فیصل محمود چوہدری", cnic: "35101-6789012-9" },
  { en: "Sadia Hussain", ur: "سعدیہ حسین", cnic: "42501-7890123-0" },
  { en: "Khalid Mehmood Bhatti", ur: "خالد محمود بھٹی", cnic: "35501-8901234-2" },
  { en: "Amjad Ali Shah", ur: "امجد علی شاہ", cnic: "54400-9012345-1" },
  { en: "Maryam Nawaz Shaikh", ur: "مریم نواز شیخ", cnic: "35202-0123456-3" },
  { en: "Imran Shaukat Mirza", ur: "عمران شوکت مرزا", cnic: "42302-1234560-5" },
  { en: "Tahira Begum Rana", ur: "طاہرہ بیگم رانا", cnic: "35402-2345670-7" },
  { en: "Bilal Ahmed Farooqi", ur: "بلال احمد فاروقی", cnic: "34202-3456780-9" },
  { en: "Shazia Anwar Baloch", ur: "شازیہ انور بلوچ", cnic: "52101-4567800-1" },
  { en: "Naveed Iqbal Javed", ur: "نوید اقبال جاوید", cnic: "35102-5678900-3" },
  { en: "Hina Altaf Khattak", ur: "حنا الطاف خٹک", cnic: "17301-6789000-5" },
  { en: "Rashid Mehmood Abbasi", ur: "راشد محمود عباسی", cnic: "37405-7890100-7" },
  { en: "Uzma Arif Gandapur", ur: "عظمیٰ عارف گنڈاپور", cnic: "17101-8901200-9" },
  { en: "Shahid Karim Leghari", ur: "شاہد کریم لغاری", cnic: "32201-9012300-1" },
  { en: "Pervaiz Elahi Tiwana", ur: "پرویز الٰہی تیوانہ", cnic: "35203-0123400-3" },
  { en: "Ghulam Mustafa Talpur", ur: "غلام مصطفیٰ تالپور", cnic: "45302-1234500-5" },
  { en: "Rabia Asif Zardari", ur: "رابعہ آصف زرداری", cnic: "44401-2345600-7" },
  { en: "Aamir Liaquat Baig", ur: "عامر لیاقت بیگ", cnic: "42202-3456700-9" },
  { en: "Zubaida Hamid Raza", ur: "زبیدہ حامد رضا", cnic: "35502-4567800-1" },
  { en: "Sajid Mahmood Gill", ur: "ساجد محمود گل", cnic: "35103-5678900-3" },
  { en: "Arif Alvi Soomro", ur: "عارف علوی سومرو", cnic: "42303-6789000-5" },
  { en: "Nadia Aziz Wattoo", ur: "نادیہ عزیز واٹو", cnic: "35403-7890100-7" },
  { en: "Kamran Tessori Makrani", ur: "کامران ٹیسوری مکرانی", cnic: "42503-8901200-9" },
  { en: "Ishtiaq Ahmed Yousafzai", ur: "اشتیاق احمد یوسفزئی", cnic: "17302-9012300-1" },
];

const VEHICLES = [
  { make_model: "Toyota Fortuner", engine_cc: 2700, year: 2022 },
  { make_model: "Honda Civic", engine_cc: 1800, year: 2021 },
  { make_model: "BMW 5 Series", engine_cc: 3000, year: 2023 },
  { make_model: "Toyota Land Cruiser", engine_cc: 4600, year: 2022 },
  { make_model: "Mercedes E-Class", engine_cc: 3500, year: 2020 },
  { make_model: "Suzuki Cultus", engine_cc: 1000, year: 2019 },
  { make_model: "Toyota Corolla", engine_cc: 1800, year: 2020 },
  { make_model: "Honda BR-V", engine_cc: 1500, year: 2021 },
  { make_model: "Audi A6", engine_cc: 3000, year: 2022 },
  { make_model: "Toyota Prado", engine_cc: 4000, year: 2021 },
];

const ADDRESSES = [
  { address: "House 12, Street 4, DHA Phase 5, Lahore", province: "Punjab", declared_value: 35000000 },
  { address: "Plot 45, Clifton Block 9, Karachi", province: "Sindh", declared_value: 52000000 },
  { address: "House 78, G-10/3, Islamabad", province: "Islamabad", declared_value: 28000000 },
  { address: "Shop 23, Saddar Bazaar, Peshawar", province: "KPK", declared_value: 8500000 },
  { address: "Plot 101, DHA Karachi Phase 6", province: "Sindh", declared_value: 68000000 },
  { address: "House 5, Model Town, Faisalabad", province: "Punjab", declared_value: 15000000 },
  { address: "Flat 12-C, Gulberg III, Lahore", province: "Punjab", declared_value: 22000000 },
  { address: "House 33, Hayatabad Phase 2, Peshawar", province: "KPK", declared_value: 12000000 },
  { address: "Plot 88, Quetta Cantt", province: "Balochistan", declared_value: 9000000 },
  { address: "House 7, F-7/4, Islamabad", province: "Islamabad", declared_value: 42000000 },
];

// ---------------------------------------------------------------------------
// Entity Resolution + Graph Intelligence enrichment
// ---------------------------------------------------------------------------

/** Phone assignment with deliberate collisions → SHARES_PHONE fraud-ring edges. */
function phoneFor(i: number): string {
  if ([1, 7, 19].includes(i)) return "0300-9990001"; // suspected ring A
  if ([5, 23].includes(i)) return "0321-8880002"; // suspected ring B
  if ([10, 20].includes(i)) return "0333-7770003"; // shared family line
  return `0345-${String(5550000 + i * 17).slice(0, 7)}`;
}

/** Shared business interests → SHARES_BUSINESS / beneficial ownership webs. */
function businessFor(i: number): string | null {
  if ([3, 13, 23].includes(i)) return "Al-Karam Traders (Pvt) Ltd";
  if ([0, 19].includes(i)) return "Madina Builders & Developers";
  if ([6, 16].includes(i)) return "Pak Royal Textiles";
  if (i % 5 === 2) return `Citizen Enterprise ${i}`;
  return null;
}

/** Family groups → FAMILY_LINK edges. */
function familyGroupFor(i: number): number | null {
  if ([2, 12].includes(i)) return 1;
  if ([4, 14].includes(i)) return 2;
  if ([8, 28].includes(i)) return 3;
  if ([10, 20].includes(i)) return 4;
  return null;
}

/**
 * Source-specific raw name variants — this is what the unsupervised Entity
 * Resolution Engine must link back into one Unified Citizen Identity:
 * "MUHAMMAD TARIQ BUTT" / "M. Tariq Butt" / "محمد طارق بٹ" / "Mohd Tariq Butt".
 */
function nameVariant(en: string, ur: string, source: string): string {
  const parts = en.split(" ");
  switch (source) {
    case "excise": // initialized first name
      return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
    case "land_registry": // Urdu script registry
      return ur;
    case "utility": { // Roman Urdu spelling variants
      return en
        .replace(/\bMuhammad\b/i, "Mohd")
        .replace(/\bAhmed\b/i, "Ahmad")
        .replace(/\bMahmood\b/i, "Mehmood")
        .replace(/\bChaudhry\b/i, "Ch.");
    }
    case "bank": // honorific prefix
      return `MR ${en.toUpperCase()}`;
    case "travel": // passport order: SURNAME, GIVEN NAMES
      return `${parts[parts.length - 1].toUpperCase()}, ${parts.slice(0, -1).join(" ").toUpperCase()}`;
    default: // fbr
      return en.toUpperCase();
  }
}

async function seed(): Promise<void> {
  // Seed users
  console.log("Seeding users...");
  await db.delete(usersTable);
  await db.insert(usersTable).values([
    { name: "Admin Officer", email: "admin@shanakht.gov.pk", passwordHash: hashPassword("Admin@123"), role: "super_admin" },
    { name: "Senior Auditor Malik", email: "auditor@shanakht.gov.pk", passwordHash: hashPassword("Audit@123"), role: "senior_auditor" },
    { name: "Observer Shah", email: "observer@shanakht.gov.pk", passwordHash: hashPassword("Obs@12345"), role: "observer" },
  ]);

  // Clear existing data
  console.log("Clearing existing data...");
  await db.delete(entityRecordLinksTable);
  await db.delete(deviationScoresTable);
  await db.delete(rawRecordsTable);
  await db.delete(entitiesTable);

  // Seed entities
  console.log("Seeding entities...");
  const entityRows: typeof entitiesTable.$inferInsert[] = ENTITY_NAMES.map((e, i) => ({
    canonicalName: e.en,
    canonicalNameUrdu: e.ur,
    cnic: e.cnic,
    province: PROVINCES[i % PROVINCES.length],
  }));

  const insertedEntities = await db.insert(entitiesTable).values(entityRows).returning();

  // Seed raw records
  console.log("Seeding raw records...");
  const rawRecords: typeof rawRecordsTable.$inferInsert[] = [];

  // FBR records (some have returns, some are non-filers)
  for (let i = 0; i < insertedEntities.length; i++) {
    const e = insertedEntities[i];
    const ur = ENTITY_NAMES[i].ur;
    if (i % 4 !== 0) { // 75% have FBR records
      rawRecords.push({
        source: "fbr",
        rawName: nameVariant(e.canonicalName, ur, "fbr"),
        cnicFragment: e.cnic?.slice(0, 5),
        payloadJson: JSON.stringify({
          year: 2023,
          declared_income: 400000 + Math.round(Math.random() * 1200000),
          tax_paid: 20000 + Math.round(Math.random() * 80000),
          filing_date: `2024-0${1 + i % 9}-15`,
          phone: phoneFor(i),
        }),
      });
    }
    // Excise records (vehicles)
    const vehicleCount = i < 8 ? 2 : 1;
    for (let v = 0; v < vehicleCount; v++) {
      const vehicle = VEHICLES[(i + v) % VEHICLES.length];
      rawRecords.push({
        source: "excise",
        rawName: nameVariant(e.canonicalName, ur, "excise"),
        cnicFragment: e.cnic?.slice(0, 5),
        payloadJson: JSON.stringify({
          ...vehicle,
          registration_no: `${["LHR", "KHI", "ISB", "PES", "QTA"][i % 5]}-${1000 + i * 7 + v}`,
          owner_cnic: e.cnic,
        }),
      });
    }
    // Land registry
    if (i % 3 !== 2) {
      const addr = ADDRESSES[i % ADDRESSES.length];
      rawRecords.push({
        source: "land_registry",
        rawName: nameVariant(e.canonicalName, ur, "land_registry"),
        cnicFragment: e.cnic?.slice(0, 5),
        payloadJson: JSON.stringify({ ...addr }),
      });
    }
    // Utility — carries phone, shared business and family group attributes
    rawRecords.push({
      source: "utility",
      rawName: nameVariant(e.canonicalName, ur, "utility"),
      cnicFragment: e.cnic?.slice(0, 5),
      payloadJson: JSON.stringify({
        consumer_id: `LESCO-${10000 + i * 13}`,
        avg_monthly_bill: 15000 + Math.round(Math.random() * 85000),
        outstanding: Math.round(Math.random() * 50000),
        phone: phoneFor(i),
        address: ADDRESSES[i % ADDRESSES.length].address,
        ...(businessFor(i) ? { business_name: businessFor(i) } : {}),
        ...(familyGroupFor(i) !== null ? { family_group: familyGroupFor(i) } : {}),
      }),
    });
    // Bank accounts — odd indexes; ring members transfer to each other
    if (i % 2 === 1) {
      const transfers =
        i === 1 ? [insertedEntities[7].id, insertedEntities[19].id]
        : i === 5 ? [insertedEntities[23].id]
        : i === 13 ? [insertedEntities[3].id]
        : [];
      rawRecords.push({
        source: "bank",
        rawName: nameVariant(e.canonicalName, ur, "bank"),
        cnicFragment: e.cnic?.slice(0, 5),
        payloadJson: JSON.stringify({
          bank_account: `PK${36 + i}HABB${String(10000000 + i * 991).padStart(8, "0")}`,
          bank_name: ["HBL", "UBL", "MCB", "Meezan"][i % 4],
          phone: phoneFor(i),
          ...(transfers.length ? { transfers_to_entity_ids: transfers } : {}),
        }),
      });
    }
    // Travel records — every third entity
    if (i % 3 === 0) {
      rawRecords.push({
        source: "travel",
        rawName: nameVariant(e.canonicalName, ur, "travel"),
        cnicFragment: e.cnic?.slice(0, 5),
        payloadJson: JSON.stringify({
          destination: ["Dubai", "London", "Istanbul", "Bangkok", "Jeddah"][i % 5],
          trips_per_year: 2 + (i % 6),
          last_exit: `2024-${String(1 + (i % 12)).padStart(2, "0")}-08`,
        }),
      });
    }
  }

  const insertedRecords = await db.insert(rawRecordsTable).values(rawRecords).returning();

  // Seed links
  console.log("Seeding entity-record links...");
  const links: typeof entityRecordLinksTable.$inferInsert[] = [];
  let recordIdx = 0;

  for (let i = 0; i < insertedEntities.length; i++) {
    const entity = insertedEntities[i];
    let recordsForEntity = 0;

    // FBR (if not non-filer)
    if (i % 4 !== 0) {
      links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.92 + Math.random() * 0.07, matchMethod: "cnic_exact" });
      recordIdx++;
      recordsForEntity++;
    }
    // Vehicles
    const vehicleCount = i < 8 ? 2 : 1;
    for (let v = 0; v < vehicleCount; v++) {
      links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.88 + Math.random() * 0.11, matchMethod: "cnic_fuzzy_name" });
      recordIdx++;
      recordsForEntity++;
    }
    // Land registry
    if (i % 3 !== 2) {
      links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.85 + Math.random() * 0.14, matchMethod: "urdu_name_cnic" });
      recordIdx++;
      recordsForEntity++;
    }
    // Utility
    links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.79 + Math.random() * 0.2, matchMethod: "address_fragment" });
    recordIdx++;
    // Bank
    if (i % 2 === 1) {
      links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.9 + Math.random() * 0.09, matchMethod: "cnic_exact" });
      recordIdx++;
    }
    // Travel
    if (i % 3 === 0) {
      links.push({ entityId: entity.id, rawRecordId: insertedRecords[recordIdx].id, matchConfidence: 0.86 + Math.random() * 0.13, matchMethod: "passport_name_transliteration" });
      recordIdx++;
    }
  }

  await db.insert(entityRecordLinksTable).values(links);

  // Seed deviation scores
  console.log("Seeding deviation scores...");
  const SCORES = [87, 91, 23, 76, 45, 82, 38, 94, 61, 17, 88, 74, 29, 85, 52, 79, 34, 67, 43, 96, 71, 58, 25, 83, 48, 62, 39, 77, 55, 92];
  const RISK_BANDS: Array<"low" | "medium" | "high" | "critical"> = ["low", "medium", "high", "critical"];

  function getRiskBand(score: number): "low" | "medium" | "high" | "critical" {
    if (score < 25) return "low";
    if (score < 50) return "medium";
    if (score < 75) return "high";
    return "critical";
  }

  const scores: typeof deviationScoresTable.$inferInsert[] = insertedEntities.map((entity, i) => {
    const score = SCORES[i % SCORES.length];
    const hasFbr = i % 4 !== 0;
    const nonFilerScore = hasFbr ? 0 : 65;
    const vehicleScore = i < 8 ? 75 : 45;
    const propertyScore = i % 3 !== 2 ? 60 : 20;
    const utilityScore = 30 + Math.round(Math.random() * 50);
    const networkScore = Math.round(Math.random() * 40);
    const travelScore = i % 3 === 0 ? 40 + (i % 6) * 8 : 10;
    const behavioralScore = 15 + Math.round(Math.random() * 45);
    const graphAnomalyScore = [1, 5, 7, 19, 23].includes(i) ? 60 + Math.round(Math.random() * 30) : Math.round(Math.random() * 30);

    const breakdown = [
      {
        component: "income_vehicle_gap",
        score: vehicleScore / 100,
        weight: 0.22,
        description: `Vehicle value exceeds declared income bracket.`,
        recordId: `EXC-${String(entity.id).padStart(4, "0")}`,
      },
      {
        component: "income_utility_gap",
        score: utilityScore / 100,
        weight: 0.14,
        description: `Monthly utility bills inconsistent with declared income.`,
        recordId: `UTL-${String(entity.id).padStart(4, "0")}`,
      },
      {
        component: "income_property_gap",
        score: propertyScore / 100,
        weight: 0.20,
        description: `Property asset value exceeds income capacity.`,
        recordId: `LR-${String(entity.id).padStart(4, "0")}`,
      },
      {
        component: "non_filer_penalty",
        score: nonFilerScore / 100,
        weight: 0.12,
        description: hasFbr ? `Tax returns filed but underpayment suspected.` : `No tax returns filed despite owning taxable assets.`,
        recordId: hasFbr ? `FBR-${String(entity.id).padStart(4, "0")}` : null,
      },
      {
        component: "network_risk",
        score: networkScore / 100,
        weight: 0.10,
        description: `Connected to flagged entities via registry overlap.`,
        recordId: null,
      },
      {
        component: "travel_anomaly",
        score: travelScore / 100,
        weight: 0.08,
        description: i % 3 === 0 ? `Frequent international travel inconsistent with declared income.` : `Travel activity within expected range.`,
        recordId: i % 3 === 0 ? `TRV-${String(entity.id).padStart(4, "0")}` : null,
      },
      {
        component: "behavioral_anomaly",
        score: behavioralScore / 100,
        weight: 0.07,
        description: `Filing/consumption behavior deviates from peer-group statistical norm.`,
        recordId: null,
      },
      {
        component: "graph_anomaly",
        score: graphAnomalyScore / 100,
        weight: 0.07,
        description: [1, 5, 7, 19, 23].includes(i)
          ? `Graph Intelligence Layer: dense shared-phone/transfer connectivity with high-risk cluster.`
          : `Graph embedding within community norm.`,
        recordId: null,
      },
    ];

    return {
      entityId: entity.id,
      score,
      riskBand: getRiskBand(score),
      componentBreakdownJson: JSON.stringify(breakdown),
    };
  });

  await db.insert(deviationScoresTable).values(scores);

  console.log(`Seeded: ${insertedEntities.length} entities, ${insertedRecords.length} records, ${links.length} links, ${scores.length} scores`);
  console.log("Seed complete!");
  process.exit(0);
}

seed().catch((err: unknown) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
