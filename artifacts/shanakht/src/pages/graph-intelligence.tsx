import { useGetGraphIntelligence } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { BrainCircuit, Share2, TrendingUp, AlertTriangle, Users } from "lucide-react";

const COMMUNITY_COLORS = ["#01411C", "#0ea5e9", "#f59e0b", "#8b5cf6", "#dc2626", "#14b8a6", "#ec4899", "#6366f1", "#d97706", "#0d9488"];

const PATTERN_META: Record<string, { label: string; className: string }> = {
  fraud_ring: { label: "Fraud Ring", className: "bg-red-100 text-red-800 border-red-200" },
  family_cluster: { label: "Family Cluster", className: "bg-blue-100 text-blue-800 border-blue-200" },
  business_network: { label: "Business Network", className: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  isolated: { label: "Isolated", className: "bg-gray-100 text-gray-600 border-gray-200" },
  mixed: { label: "Mixed", className: "bg-amber-100 text-amber-800 border-amber-200" },
};

export default function GraphIntelligence() {
  const { data: intel } = useGetGraphIntelligence();

  const scatterData = (intel?.nodes ?? []).map((n) => ({
    x: n.embedding2d.x,
    y: n.embedding2d.y,
    z: Math.max(40, n.propagatedScore * 4),
    name: n.name,
    community: n.community,
    score: n.propagatedScore,
  }));

  const propagated = (intel?.riskPropagation ?? []).slice(0, 8);

  // Bug Fix #1: Deduplicate communities using a Map keyed by community id.
  // This prevents the looping duplicate-render bug where the same community
  // entry appears multiple times (e.g. "green is an individual" × N).
  const seenCommunityIds = new Set<number>();
  const uniqueCommunities = (intel?.communities ?? []).filter((c) => {
    if (seenCommunityIds.has(c.id)) return false;
    seenCommunityIds.add(c.id);
    return true;
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BrainCircuit className="w-6 h-6 text-primary" />
          Graph Intelligence Layer
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Node2Vec-style graph embeddings, community detection, risk propagation and structural anomaly detection — surfacing patterns invisible to rule-based scoring.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-primary text-primary-foreground">
          <CardContent className="p-5">
            <div className="text-xs opacity-80 uppercase tracking-wider font-semibold">Graph Nodes</div>
            <div className="text-3xl font-bold mt-1">{intel?.nodes?.length ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Relationship Edges</div>
            <div className="text-3xl font-bold mt-1">{intel?.edges?.length ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Communities</div>
            <div className="text-3xl font-bold text-primary mt-1">{uniqueCommunities.length || (intel?.communities?.length ?? "—")}</div>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-5">
            <div className="text-xs text-red-800 uppercase tracking-wider font-semibold">Structural Anomalies</div>
            <div className="text-3xl font-bold text-red-600 mt-1">{intel?.anomalies?.length ?? "—"}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Embedding map */}
        <Card>
          <CardHeader>
            <CardTitle>Graph Embedding Map</CardTitle>
            <p className="text-xs text-gray-500">2D projection of random-walk node embeddings. Color = community, size = propagated risk.</p>
          </CardHeader>
          <CardContent className="h-[400px]">
            {scatterData.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="x" hide domain={["auto", "auto"]} />
                  <YAxis type="number" dataKey="y" hide domain={["auto", "auto"]} />
                  <ZAxis type="number" dataKey="z" range={[60, 400]} />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    content={({ payload }) => {
                      const p = payload?.[0]?.payload;
                      if (!p) return null;
                      return (
                        <div className="bg-white border rounded-md shadow-md p-2 text-xs">
                          <div className="font-bold">{p.name}</div>
                          <div>Community {p.community} · Risk {p.score}</div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterData}>
                    {scatterData.map((d, i) => (
                      <Cell key={i} fill={COMMUNITY_COLORS[d.community % COMMUNITY_COLORS.length]} fillOpacity={0.8} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Communities — deduplicated */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              Detected Communities
            </CardTitle>
            <p className="text-xs text-gray-500">Label-propagation community detection with behavioral pattern classification.</p>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[400px]">
            <div className="divide-y">
              {uniqueCommunities.map((c) => {
                const meta = PATTERN_META[c.pattern] ?? PATTERN_META.mixed;
                return (
                  <div key={c.id} className="p-4">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ background: COMMUNITY_COLORS[c.id % COMMUNITY_COLORS.length] }} />
                        <span className="font-semibold text-sm">{c.label}</span>
                        <Badge variant="outline" className={`text-[10px] ${meta.className}`}>{meta.label}</Badge>
                      </div>
                      <span className="text-xs font-mono text-gray-500">{c.size} members</span>
                    </div>
                    <div className="flex gap-4 text-xs text-gray-500 mt-1">
                      <span>Avg risk: <span className={`font-bold ${c.avgRisk >= 60 ? "text-red-600" : "text-gray-700"}`}>{c.avgRisk}</span></span>
                      <span>Max risk: <span className="font-bold text-gray-700">{c.maxRisk}</span></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk propagation */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Risk Propagation
            </CardTitle>
            <p className="text-xs text-gray-500">Low-risk individuals connected to high-risk entities inherit network risk through iterative propagation.</p>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[420px]">
            <div className="divide-y">
              {propagated.map((p) => (
                <div key={p.id} className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-sm">{p.name}</span>
                    <div className="flex items-center gap-2 font-mono text-sm">
                      <span className="text-gray-400">{p.baseScore}</span>
                      <span className="text-gray-300">→</span>
                      <span className="font-bold text-red-600">{p.propagatedScore}</span>
                      <Badge className="bg-red-100 text-red-700 border-red-200 text-[10px]" variant="outline">
                        +{p.propagatedScore - p.baseScore} inherited
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.inheritedFrom.map((src, i) => (
                      <span key={i} className="text-[11px] bg-gray-100 border px-1.5 py-0.5 rounded">
                        <Share2 className="w-3 h-3 inline mr-1 text-primary" />
                        {src.name} <span className="text-gray-400 font-mono">({src.relationship})</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {propagated.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-8">No propagation events detected.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Anomalies */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Graph Anomaly Detection
            </CardTitle>
            <p className="text-xs text-gray-500">Embedding-space outliers and risk-inheritance anomalies ranked by anomaly score.</p>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[420px]">
            <div className="divide-y">
              {(intel?.anomalies ?? []).map((a, idx) => (
                <div key={a.id} className="p-4 flex items-start gap-3">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-600 border border-red-200 flex items-center justify-center font-bold text-xs">
                    {idx + 1}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-sm">{a.name}</span>
                      <span className="font-mono font-bold text-red-600">{a.anomalyScore}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{a.reason}</p>
                    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mt-2">
                      <div className="h-full bg-gradient-to-r from-amber-400 to-red-500 rounded-full" style={{ width: `${Math.min(100, a.anomalyScore)}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
