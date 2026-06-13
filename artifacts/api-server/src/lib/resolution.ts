/**
 * SHANAKHT AI — Entity Resolution Engine
 *
 * Unsupervised 4-level resolution pipeline producing Unified Citizen
 * Identities with a 0–100 confidence score on every linkage decision.
 *
 *   Level 1 — Rule-Based Matching        (exact name / CNIC / address / phone)
 *   Level 2 — Probabilistic Matching     (Jaro-Winkler + TF-IDF cosine,
 *                                         Splink/Fellegi-Sunter style scoring)
 *   Level 3 — Embedding Similarity       (character n-gram name & address
 *                                         embeddings, cosine similarity)
 *   Level 4 — Unsupervised Clustering    (DBSCAN over the pairwise
 *                                         similarity-derived distance matrix)
 */
import { normalizeName } from "./urdu";

// ---------------------------------------------------------------------------
// Level 2 primitives — string similarity
// ---------------------------------------------------------------------------

/** Jaro similarity between two strings (0..1). */
function jaro(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  const len1 = s1.length, len2 = s2.length;
  if (!len1 || !len2) return 0;
  const matchWindow = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);
  const m1 = new Array<boolean>(len1).fill(false);
  const m2 = new Array<boolean>(len2).fill(false);
  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const lo = Math.max(0, i - matchWindow);
    const hi = Math.min(len2 - 1, i + matchWindow);
    for (let j = lo; j <= hi; j++) {
      if (!m2[j] && s1[i] === s2[j]) { m1[i] = m2[j] = true; matches++; break; }
    }
  }
  if (!matches) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < len1; i++) {
    if (!m1[i]) continue;
    while (!m2[k]) k++;
    if (s1[i] !== s2[k]) t++;
    k++;
  }
  t /= 2;
  return (matches / len1 + matches / len2 + (matches - t) / matches) / 3;
}

/** Jaro-Winkler similarity (0..1) with standard prefix scaling p = 0.1. */
export function jaroWinkler(s1: string, s2: string): number {
  const j = jaro(s1, s2);
  let prefix = 0;
  for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
    if (s1[i] === s2[i]) prefix++; else break;
  }
  return j + prefix * 0.1 * (1 - j);
}

/** TF-IDF cosine similarity between two token arrays given corpus DF. */
export function tfidfCosine(
  tokensA: string[],
  tokensB: string[],
  docFreq: Map<string, number>,
  corpusSize: number,
): number {
  const vec = (tokens: string[]): Map<string, number> => {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const v = new Map<string, number>();
    for (const [t, f] of tf) {
      const df = docFreq.get(t) ?? 1;
      v.set(t, f * Math.log((corpusSize + 1) / (df + 1)));
    }
    return v;
  };
  const a = vec(tokensA), b = vec(tokensB);
  let dot = 0, na = 0, nb = 0;
  for (const [t, w] of a) { na += w * w; if (b.has(t)) dot += w * (b.get(t) ?? 0); }
  for (const [, w] of b) nb += w * w;
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// ---------------------------------------------------------------------------
// Level 3 primitives — character n-gram embeddings
// ---------------------------------------------------------------------------

const EMBED_DIM = 64;

function hashToken(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Character trigram hashed embedding — a deterministic, dependency-free
 * analogue of subword sentence-transformer embeddings, suitable for
 * name/address vectors at this dataset scale.
 */
export function embed(text: string): number[] {
  const v = new Array<number>(EMBED_DIM).fill(0);
  const s = `^${text.toLowerCase().replace(/\s+/g, "_")}$`;
  for (let i = 0; i < s.length - 2; i++) {
    const gram = s.slice(i, i + 3);
    const h = hashToken(gram);
    v[h % EMBED_DIM] += ((h >> 8) % 2 === 0 ? 1 : -1);
  }
  const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export function cosine(a: number[], b: number[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}

// ---------------------------------------------------------------------------
// Level 4 — DBSCAN clustering
// ---------------------------------------------------------------------------

/**
 * DBSCAN over a precomputed distance function.
 * Returns cluster label per point (-1 = noise / singleton).
 */
export function dbscan(
  n: number,
  dist: (i: number, j: number) => number,
  eps: number,
  minPts: number,
): number[] {
  const labels = new Array<number>(n).fill(-2); // -2 unvisited, -1 noise
  let cluster = -1;
  const neighbors = (i: number): number[] => {
    const out: number[] = [];
    for (let j = 0; j < n; j++) if (i !== j && dist(i, j) <= eps) out.push(j);
    return out;
  };
  for (let i = 0; i < n; i++) {
    if (labels[i] !== -2) continue;
    const nbrs = neighbors(i);
    if (nbrs.length + 1 < minPts) { labels[i] = -1; continue; }
    cluster++;
    labels[i] = cluster;
    const queue = [...nbrs];
    while (queue.length) {
      const q = queue.shift()!;
      if (labels[q] === -1) labels[q] = cluster;
      if (labels[q] !== -2) continue;
      labels[q] = cluster;
      const qn = neighbors(q);
      if (qn.length + 1 >= minPts) queue.push(...qn);
    }
  }
  return labels;
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

export interface ResolutionRecord {
  id: number;
  source: string;
  rawName: string;
  cnicFragment: string | null;
  address?: string | null;
  phone?: string | null;
}

export interface PairDecision {
  recordA: number;
  recordB: number;
  level: 1 | 2 | 3 | 4;
  method: string;
  /** 0–100 confidence on this linkage decision. */
  confidence: number;
  signals: Record<string, number>;
}

export interface ResolutionCluster {
  clusterId: number;
  recordIds: number[];
  canonicalName: string;
  /** Mean pairwise confidence of all links inside the cluster, 0–100. */
  confidence: number;
}

export interface PipelineResult {
  records: number;
  candidatePairs: number;
  decisions: PairDecision[];
  clusters: ResolutionCluster[];
  levelStats: Array<{ level: number; name: string; matched: number; techniques: string[] }>;
  confidenceDistribution: Array<{ bucket: string; count: number }>;
}

/** Run the full 4-level resolution pipeline over raw records. */
export function runResolutionPipeline(records: ResolutionRecord[]): PipelineResult {
  const normalized = records.map((r) => normalizeName(r.rawName));
  const embeddings = records.map((r, i) => embed(normalized[i].canonical || r.rawName));
  const addrEmbeddings = records.map((r) => (r.address ? embed(r.address) : null));

  // Corpus document frequencies for TF-IDF.
  const docFreq = new Map<string, number>();
  for (const n of normalized) {
    for (const t of new Set(n.tokens)) docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
  }

  const decisions: PairDecision[] = [];
  const pairSim = new Map<string, number>(); // similarity 0..1 for DBSCAN distances
  const key = (i: number, j: number) => (i < j ? `${i}:${j}` : `${j}:${i}`);

  let candidatePairs = 0;
  const n = records.length;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // Blocking: share a canonical token, CNIC prefix, phone, or address word.
      const a = records[i], b = records[j];
      const na = normalized[i], nb = normalized[j];
      const sharesToken = na.tokens.some((t) => nb.tokens.includes(t));
      const sharesCnic = Boolean(a.cnicFragment && b.cnicFragment && a.cnicFragment === b.cnicFragment);
      const sharesPhone = Boolean(a.phone && b.phone && a.phone === b.phone);
      if (!sharesToken && !sharesCnic && !sharesPhone) continue;
      candidatePairs++;

      // ---- Level 1: rule-based exact matching --------------------------
      const exactName = na.canonical.length > 0 && na.canonical === nb.canonical;
      const exactAddress = Boolean(a.address && b.address && a.address.trim().toLowerCase() === b.address.trim().toLowerCase());
      if ((exactName && sharesCnic) || (exactName && exactAddress) || (exactName && sharesPhone)) {
        const conf = sharesCnic ? 99 : 97;
        decisions.push({
          recordA: a.id, recordB: b.id, level: 1,
          method: sharesCnic ? "exact_name_cnic" : exactAddress ? "exact_name_address" : "exact_name_phone",
          confidence: conf,
          signals: { exact_name: 1, exact_cnic: sharesCnic ? 1 : 0, exact_address: exactAddress ? 1 : 0, exact_phone: sharesPhone ? 1 : 0 },
        });
        pairSim.set(key(i, j), 0.99);
        continue;
      }

      // ---- Level 2: probabilistic (Jaro-Winkler + TF-IDF) --------------
      const jw = jaroWinkler(na.canonical, nb.canonical);
      const tfidf = tfidfCosine(na.tokens, nb.tokens, docFreq, n);
      // Token containment: "muhammad ahmed" ⊂ "chaudhry muhammad ahmed"
      // (honorific / tribal-prefix variants of the same person).
      const shorter = na.tokens.length <= nb.tokens.length ? na.tokens : nb.tokens;
      const longer = na.tokens.length <= nb.tokens.length ? nb.tokens : na.tokens;
      const containment = shorter.length >= 2 && shorter.every((t) => longer.includes(t)) ? 1 : 0;
      // Fellegi-Sunter style log-odds combination of agreement signals.
      const cnicBoost = sharesCnic ? 0.25 : 0;
      const probScore = Math.min(1, Math.max(0.55 * jw + 0.35 * tfidf, containment * 0.88) + cnicBoost);
      if (probScore >= 0.82) {
        decisions.push({
          recordA: a.id, recordB: b.id, level: 2,
          method: containment && 0.55 * jw + 0.35 * tfidf + cnicBoost < 0.82 ? "probabilistic_token_containment" : "probabilistic_jw_tfidf",
          confidence: Math.round(probScore * 95),
          signals: { jaro_winkler: round2(jw), tfidf_cosine: round2(tfidf), token_containment: containment, cnic_agreement: sharesCnic ? 1 : 0 },
        });
        pairSim.set(key(i, j), probScore);
        continue;
      }

      // ---- Level 3: embedding similarity --------------------------------
      const nameSim = cosine(embeddings[i], embeddings[j]);
      const addrSim = addrEmbeddings[i] && addrEmbeddings[j] ? cosine(addrEmbeddings[i]!, addrEmbeddings[j]!) : 0;
      const embScore = 0.75 * nameSim + 0.25 * addrSim + (sharesCnic ? 0.15 : 0);
      if (embScore >= 0.78) {
        decisions.push({
          recordA: a.id, recordB: b.id, level: 3,
          method: "embedding_cosine",
          confidence: Math.round(Math.min(0.94, embScore) * 92),
          signals: { name_embedding_cosine: round2(nameSim), address_embedding_cosine: round2(addrSim) },
        });
        pairSim.set(key(i, j), embScore);
        continue;
      }

      // Keep weak similarity for clustering distance, no direct decision.
      pairSim.set(key(i, j), Math.max(probScore, embScore));
    }
  }

  // ---- Level 4: DBSCAN clustering over distance = 1 - similarity ---------
  const dist = (i: number, j: number) => 1 - (pairSim.get(key(i, j)) ?? 0);
  const labels = dbscan(n, dist, 0.22, 2);

  const clusterMap = new Map<number, number[]>();
  labels.forEach((label, idx) => {
    if (label < 0) return;
    if (!clusterMap.has(label)) clusterMap.set(label, []);
    clusterMap.get(label)!.push(idx);
  });

  const decided = new Set(decisions.map((d) => key(
    records.findIndex((r) => r.id === d.recordA),
    records.findIndex((r) => r.id === d.recordB),
  )));

  const clusters: ResolutionCluster[] = [];
  for (const [label, idxs] of clusterMap) {
    let total = 0, count = 0;
    for (let x = 0; x < idxs.length; x++) {
      for (let y = x + 1; y < idxs.length; y++) {
        const s = pairSim.get(key(idxs[x], idxs[y])) ?? 0;
        total += s; count++;
        // Cluster-derived linkage decisions for pairs no earlier level decided.
        if (!decided.has(key(idxs[x], idxs[y])) && s > 0.5) {
          decisions.push({
            recordA: records[idxs[x]].id, recordB: records[idxs[y]].id, level: 4,
            method: "dbscan_cluster",
            confidence: Math.round(s * 85),
            signals: { cluster_similarity: round2(s) },
          });
        }
      }
    }
    const mean = count ? total / count : 0;
    // Longest raw name in the cluster becomes the canonical surface form.
    const canonical = idxs.map((i) => records[i].rawName).sort((a, b) => b.length - a.length)[0];
    clusters.push({
      clusterId: label,
      recordIds: idxs.map((i) => records[i].id),
      canonicalName: canonical,
      confidence: Math.round(mean * 100),
    });
  }

  const levelStats = [
    { level: 1, name: "Rule-Based Matching", matched: decisions.filter((d) => d.level === 1).length, techniques: ["Exact name", "Exact CNIC", "Exact address", "Exact phone"] },
    { level: 2, name: "Probabilistic Matching", matched: decisions.filter((d) => d.level === 2).length, techniques: ["Jaro-Winkler", "TF-IDF cosine", "Fellegi-Sunter weighting"] },
    { level: 3, name: "Embedding Similarity", matched: decisions.filter((d) => d.level === 3).length, techniques: ["Name n-gram embeddings", "Address embeddings", "Cosine similarity"] },
    { level: 4, name: "Unsupervised Clustering", matched: decisions.filter((d) => d.level === 4).length, techniques: ["DBSCAN", "Transitive closure"] },
  ];

  const buckets = [0, 0, 0, 0, 0]; // <60, 60-70, 70-80, 80-90, 90-100
  for (const d of decisions) {
    if (d.confidence < 60) buckets[0]++;
    else if (d.confidence < 70) buckets[1]++;
    else if (d.confidence < 80) buckets[2]++;
    else if (d.confidence < 90) buckets[3]++;
    else buckets[4]++;
  }

  return {
    records: n,
    candidatePairs,
    decisions,
    clusters: clusters.sort((a, b) => b.recordIds.length - a.recordIds.length),
    levelStats,
    confidenceDistribution: [
      { bucket: "< 60", count: buckets[0] },
      { bucket: "60–70", count: buckets[1] },
      { bucket: "70–80", count: buckets[2] },
      { bucket: "80–90", count: buckets[3] },
      { bucket: "90–100", count: buckets[4] },
    ],
  };
}

// ---------------------------------------------------------------------------
// Evaluation against ground truth (Requirement 4)
// ---------------------------------------------------------------------------

export interface EvaluationResult {
  precision: number;
  recall: number;
  f1: number;
  linkRate: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegativePairs: number;
  confidenceDistribution: Array<{ bucket: string; count: number }>;
  graphDetectionAccuracy: number;
  perLevel: Array<{ level: number; name: string; matched: number; precision: number }>;
}

/**
 * Evaluate pipeline output against a known ground-truth partition
 * (records sharing groundTruth[id] belong to the same real citizen).
 */
export function evaluatePipeline(
  records: ResolutionRecord[],
  groundTruth: Map<number, number>,
  result: PipelineResult,
): EvaluationResult {
  const sameTruth = (a: number, b: number) =>
    groundTruth.has(a) && groundTruth.has(b) && groundTruth.get(a) === groundTruth.get(b);

  // Predicted links = union of pairwise decisions + intra-cluster pairs.
  const predicted = new Set<string>();
  const pkey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (const d of result.decisions) predicted.add(pkey(d.recordA, d.recordB));
  for (const c of result.clusters) {
    for (let i = 0; i < c.recordIds.length; i++)
      for (let j = i + 1; j < c.recordIds.length; j++)
        predicted.add(pkey(c.recordIds[i], c.recordIds[j]));
  }

  // All true pairs.
  const truePairs = new Set<string>();
  const byTruth = new Map<number, number[]>();
  for (const r of records) {
    const g = groundTruth.get(r.id);
    if (g === undefined) continue;
    if (!byTruth.has(g)) byTruth.set(g, []);
    byTruth.get(g)!.push(r.id);
  }
  for (const ids of byTruth.values()) {
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        truePairs.add(pkey(ids[i], ids[j]));
  }

  let tp = 0, fp = 0;
  for (const p of predicted) {
    if (truePairs.has(p)) tp++; else fp++;
  }
  const fn = [...truePairs].filter((p) => !predicted.has(p)).length;
  const totalPairs = (records.length * (records.length - 1)) / 2;
  const tn = totalPairs - tp - fp - fn;

  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const linkedRecords = new Set<number>();
  for (const c of result.clusters) c.recordIds.forEach((id) => linkedRecords.add(id));
  const linkRate = records.length ? linkedRecords.size / records.length : 0;

  const perLevel = result.levelStats.map((ls) => {
    const lvlDecisions = result.decisions.filter((d) => d.level === ls.level);
    const lvlTp = lvlDecisions.filter((d) => sameTruth(d.recordA, d.recordB)).length;
    return {
      level: ls.level,
      name: ls.name,
      matched: ls.matched,
      precision: lvlDecisions.length ? round2(lvlTp / lvlDecisions.length) : 1,
    };
  });

  // Graph detection accuracy: fraction of clusters whose members all share
  // one ground-truth identity (cluster purity).
  let pure = 0;
  for (const c of result.clusters) {
    const truths = new Set(c.recordIds.map((id) => groundTruth.get(id)));
    if (truths.size === 1) pure++;
  }
  const graphDetectionAccuracy = result.clusters.length ? pure / result.clusters.length : 0;

  return {
    precision: round2(precision),
    recall: round2(recall),
    f1: round2(f1),
    linkRate: round2(linkRate),
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    trueNegativePairs: tn,
    confidenceDistribution: result.confidenceDistribution,
    graphDetectionAccuracy: round2(graphDetectionAccuracy),
    perLevel,
  };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
