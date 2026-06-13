/**
 * SHANAKHT AI — Graph Intelligence Layer
 *
 * Operates on the cross-entity graph derived from shared attributes
 * (phones, addresses, businesses, bank transfers, family links) to surface
 * suspicious patterns invisible to rule-based scoring:
 *
 *   • Node embeddings        — Node2Vec-style random-walk co-occurrence vectors
 *   • Community detection    — label propagation (GraphSAGE-neighborhood style
 *                              aggregation over typed edges)
 *   • Risk propagation       — iterative diffusion: low-risk individuals
 *                              connected to multiple high-risk entities
 *                              inherit network risk
 *   • Anomaly detection      — embedding distance from community centroid
 */

export interface IntelNode {
  id: number;
  name: string;
  baseScore: number; // deviation score 0–100
  province: string;
}

export interface IntelEdge {
  source: number;
  target: number;
  relationship:
    | "SHARES_PHONE"
    | "SHARES_ADDRESS"
    | "SHARES_BUSINESS"
    | "FAMILY_LINK"
    | "TRANSFERRED_TO"
    | "CONNECTED_TO"
    | "REGISTERED_AT";
  weight: number;
}

export interface GraphIntelligence {
  nodes: Array<{
    id: number;
    name: string;
    province: string;
    baseScore: number;
    propagatedScore: number;
    inheritedRisk: number;
    community: number;
    anomalyScore: number;
    degree: number;
    embedding2d: { x: number; y: number };
  }>;
  edges: Array<{ source: number; target: number; relationship: string; weight: number }>;
  communities: Array<{
    id: number;
    size: number;
    avgRisk: number;
    maxRisk: number;
    label: string;
    memberIds: number[];
    pattern: "fraud_ring" | "family_cluster" | "business_network" | "isolated" | "mixed";
  }>;
  anomalies: Array<{ id: number; name: string; anomalyScore: number; reason: string }>;
  riskPropagation: Array<{
    id: number;
    name: string;
    baseScore: number;
    propagatedScore: number;
    inheritedFrom: Array<{ id: number; name: string; relationship: string }>;
  }>;
}

const WALK_LENGTH = 6;
const WALKS_PER_NODE = 12;
const EMBED_DIM = 16;

/** Deterministic PRNG so graph intelligence output is stable across runs. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeGraphIntelligence(
  nodes: IntelNode[],
  edges: IntelEdge[],
): GraphIntelligence {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const n = nodes.length;
  const adj: Array<Array<{ to: number; w: number; rel: string }>> = nodes.map(() => []);
  for (const e of edges) {
    const a = idx.get(e.source), b = idx.get(e.target);
    if (a === undefined || b === undefined) continue;
    adj[a].push({ to: b, w: e.weight, rel: e.relationship });
    adj[b].push({ to: a, w: e.weight, rel: e.relationship });
  }

  // ---- Node2Vec-style embeddings -----------------------------------------
  const rand = mulberry32(42);
  const cooc: Array<Map<number, number>> = nodes.map(() => new Map());
  for (let start = 0; start < n; start++) {
    for (let w = 0; w < WALKS_PER_NODE; w++) {
      let cur = start;
      const walk = [cur];
      for (let s = 0; s < WALK_LENGTH; s++) {
        const nbrs = adj[cur];
        if (!nbrs.length) break;
        cur = nbrs[Math.floor(rand() * nbrs.length)].to;
        walk.push(cur);
      }
      for (let i = 0; i < walk.length; i++) {
        for (let j = Math.max(0, i - 2); j < Math.min(walk.length, i + 3); j++) {
          if (i === j) continue;
          cooc[walk[i]].set(walk[j], (cooc[walk[i]].get(walk[j]) ?? 0) + 1);
        }
      }
    }
  }
  // Hashed co-occurrence projection → EMBED_DIM vector.
  const embeddings: number[][] = nodes.map((_, i) => {
    const v = new Array<number>(EMBED_DIM).fill(0);
    for (const [other, count] of cooc[i]) {
      const h = (other * 2654435761) >>> 0;
      v[h % EMBED_DIM] += count * (((h >> 4) & 1) ? 1 : -1);
    }
    const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1;
    return v.map((x) => x / norm);
  });

  // ---- Community detection: label propagation ----------------------------
  const labels = nodes.map((_, i) => i);
  for (let iter = 0; iter < 10; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (!adj[i].length) continue;
      const counts = new Map<number, number>();
      for (const { to, w } of adj[i]) counts.set(labels[to], (counts.get(labels[to]) ?? 0) + w);
      let best = labels[i], bestCount = -1;
      for (const [lab, c] of counts) {
        if (c > bestCount || (c === bestCount && lab < best)) { best = lab; bestCount = c; }
      }
      if (best !== labels[i]) { labels[i] = best; changed = true; }
    }
    if (!changed) break;
  }
  // Renumber communities 0..k.
  const commIds = new Map<number, number>();
  const community = labels.map((l) => {
    if (!commIds.has(l)) commIds.set(l, commIds.size);
    return commIds.get(l)!;
  });

  // ---- Risk propagation ---------------------------------------------------
  // score_{t+1}(i) = max(base(i), base(i) + α · Σ_j w_ij · score_t(j) / deg(i))
  const ALPHA = 0.35;
  let scores = nodes.map((nd) => nd.baseScore);
  for (let iter = 0; iter < 4; iter++) {
    const next = [...scores];
    for (let i = 0; i < n; i++) {
      if (!adj[i].length) continue;
      const totalW = adj[i].reduce((s, e) => s + e.w, 0);
      const neighborRisk = adj[i].reduce((s, e) => s + e.w * scores[e.to], 0) / (totalW || 1);
      next[i] = Math.min(100, Math.max(nodes[i].baseScore, Math.round(nodes[i].baseScore * (1 - ALPHA) + (nodes[i].baseScore + neighborRisk) * 0.5 * ALPHA + neighborRisk * ALPHA * 0.5)));
    }
    scores = next;
  }

  // ---- Anomaly detection: distance from community centroid ----------------
  const centroids = new Map<number, number[]>();
  const commCounts = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const c = community[i];
    if (!centroids.has(c)) centroids.set(c, new Array(EMBED_DIM).fill(0));
    const cen = centroids.get(c)!;
    for (let d = 0; d < EMBED_DIM; d++) cen[d] += embeddings[i][d];
    commCounts.set(c, (commCounts.get(c) ?? 0) + 1);
  }
  for (const [c, cen] of centroids) {
    const count = commCounts.get(c) ?? 1;
    for (let d = 0; d < EMBED_DIM; d++) cen[d] /= count;
  }
  const anomalyScores = nodes.map((_, i) => {
    const cen = centroids.get(community[i])!;
    let dist = 0;
    for (let d = 0; d < EMBED_DIM; d++) dist += (embeddings[i][d] - cen[d]) ** 2;
    const structural = Math.sqrt(dist);
    // Combine structural deviation with risk-vs-neighborhood mismatch.
    const inherited = scores[i] - nodes[i].baseScore;
    return Math.min(100, Math.round(structural * 55 + inherited * 0.9));
  });

  // ---- 2D projection of embeddings for visualization ----------------------
  // Simple deterministic projection: first two principal-ish axes via
  // power-iteration-free random projection (stable seed).
  const proj = mulberry32(7);
  const axis1 = Array.from({ length: EMBED_DIM }, () => proj() - 0.5);
  const axis2 = Array.from({ length: EMBED_DIM }, () => proj() - 0.5);
  const embedding2d = embeddings.map((v) => ({
    x: Math.round(v.reduce((s, x, d) => s + x * axis1[d], 0) * 1000) / 10,
    y: Math.round(v.reduce((s, x, d) => s + x * axis2[d], 0) * 1000) / 10,
  }));

  // ---- Assemble community summaries ---------------------------------------
  const communityMembers = new Map<number, number[]>();
  community.forEach((c, i) => {
    if (!communityMembers.has(c)) communityMembers.set(c, []);
    communityMembers.get(c)!.push(i);
  });

  const communities = [...communityMembers.entries()].map(([id, members]) => {
    const avgRisk = Math.round(members.reduce((s, i) => s + scores[i], 0) / members.length);
    const maxRisk = Math.max(...members.map((i) => scores[i]));
    const relCounts = new Map<string, number>();
    for (const i of members) {
      for (const e of adj[i]) {
        if (community[e.to] === id) relCounts.set(e.rel, (relCounts.get(e.rel) ?? 0) + 1);
      }
    }
    let pattern: "fraud_ring" | "family_cluster" | "business_network" | "isolated" | "mixed" = "mixed";
    if (members.length === 1) pattern = "isolated";
    else if (avgRisk >= 65 && ((relCounts.get("SHARES_PHONE") ?? 0) + (relCounts.get("TRANSFERRED_TO") ?? 0)) >= 2) pattern = "fraud_ring";
    else if ((relCounts.get("FAMILY_LINK") ?? 0) >= (members.length - 1)) pattern = "family_cluster";
    else if ((relCounts.get("SHARES_BUSINESS") ?? 0) >= 2) pattern = "business_network";
    const labelMap = {
      fraud_ring: "Suspected Fraud Ring",
      family_cluster: "Family Cluster",
      business_network: "Business Network",
      isolated: "Isolated Entity",
      mixed: "Mixed Network",
    } as const;
    return {
      id,
      size: members.length,
      avgRisk,
      maxRisk,
      label: labelMap[pattern],
      memberIds: members.map((i) => nodes[i].id),
      pattern,
    };
  }).sort((a, b) => b.avgRisk - a.avgRisk);

  const riskPropagation = nodes
    .map((nd, i) => ({
      id: nd.id,
      name: nd.name,
      baseScore: nd.baseScore,
      propagatedScore: scores[i],
      inheritedFrom: adj[i]
        .filter((e) => nodes[e.to].baseScore >= 70)
        .map((e) => ({ id: nodes[e.to].id, name: nodes[e.to].name, relationship: e.rel })),
    }))
    .filter((r) => r.propagatedScore > r.baseScore)
    .sort((a, b) => (b.propagatedScore - b.baseScore) - (a.propagatedScore - a.baseScore));

  const anomalies = nodes
    .map((nd, i) => ({
      id: nd.id,
      name: nd.name,
      anomalyScore: anomalyScores[i],
      reason:
        scores[i] - nd.baseScore > 10
          ? `Low declared risk (${nd.baseScore}) but inherits ${scores[i] - nd.baseScore} points from high-risk network neighbors`
          : `Structural position deviates from community ${community[i]} norm — atypical connection pattern`,
    }))
    .filter((a) => a.anomalyScore >= 15)
    .sort((a, b) => b.anomalyScore - a.anomalyScore)
    .slice(0, 15);

  return {
    nodes: nodes.map((nd, i) => ({
      id: nd.id,
      name: nd.name,
      province: nd.province,
      baseScore: nd.baseScore,
      propagatedScore: scores[i],
      inheritedRisk: scores[i] - nd.baseScore,
      community: community[i],
      anomalyScore: anomalyScores[i],
      degree: adj[i].length,
      embedding2d: embedding2d[i],
    })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, relationship: e.relationship, weight: e.weight })),
    communities,
    anomalies,
    riskPropagation,
  };
}

// ---------------------------------------------------------------------------
// Cross-entity graph construction from raw record payloads
// ---------------------------------------------------------------------------

export interface EntityPayloadSummary {
  entityId: number;
  name: string;
  province: string;
  baseScore: number;
  phones: string[];
  addresses: string[];
  businesses: string[];
  bankAccounts: string[];
  familyGroup: number | null;
  transfersTo: number[];
}

/** Derive typed cross-entity edges from shared attributes. */
export function buildCrossEntityEdges(entities: EntityPayloadSummary[]): IntelEdge[] {
  const edges: IntelEdge[] = [];
  const seen = new Set<string>();
  const push = (a: number, b: number, rel: IntelEdge["relationship"], w: number) => {
    const k = a < b ? `${a}:${b}:${rel}` : `${b}:${a}:${rel}`;
    if (seen.has(k) || a === b) return;
    seen.add(k);
    edges.push({ source: a, target: b, relationship: rel, weight: w });
  };

  const byAttr = (extract: (e: EntityPayloadSummary) => string[], rel: IntelEdge["relationship"], w: number, maxGroup = 15) => {
    const map = new Map<string, number[]>();
    for (const e of entities) {
      for (const v of extract(e)) {
        if (!v) continue;
        if (!map.has(v)) map.set(v, []);
        map.get(v)!.push(e.entityId);
      }
    }
    for (const ids of map.values()) {
      // Skip trivial (singleton) and giant groups to keep graph sparse & meaningful
      if (ids.length < 2 || ids.length > maxGroup) continue;
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) push(ids[i], ids[j], rel, w);
    }
  };

  byAttr((e) => e.phones, "SHARES_PHONE", 1.0);
  byAttr((e) => e.addresses, "SHARES_ADDRESS", 0.8);
  byAttr((e) => e.businesses, "SHARES_BUSINESS", 0.9);

  // Family links from shared family group.
  const byFamily = new Map<number, number[]>();
  for (const e of entities) {
    if (e.familyGroup === null) continue;
    if (!byFamily.has(e.familyGroup)) byFamily.set(e.familyGroup, []);
    byFamily.get(e.familyGroup)!.push(e.entityId);
  }
  for (const ids of byFamily.values()) {
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) push(ids[i], ids[j], "FAMILY_LINK", 0.7);
  }

  // Bank transfers (directional in meaning, undirected in propagation).
  for (const e of entities) {
    for (const target of e.transfersTo) push(e.entityId, target, "TRANSFERRED_TO", 1.0);
  }

  return edges;
}
