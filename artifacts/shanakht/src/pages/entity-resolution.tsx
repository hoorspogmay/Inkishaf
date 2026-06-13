import { useState } from "react";
import {
  useGetResolutionPipeline,
  useResolveName,
  useGetTransliterationTable,
} from "@workspace/api-client-react";
import type { ResolveNameResult } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { GitMerge, Languages, Wand2, Layers3, Fingerprint } from "lucide-react";

const LEVEL_META: Record<number, { name: string; color: string; techniques: string }> = {
  1: { name: "Rule-Based Matching", color: "bg-green-100 text-green-800 border-green-200", techniques: "Exact name · CNIC · address · phone" },
  2: { name: "Probabilistic Matching", color: "bg-blue-100 text-blue-800 border-blue-200", techniques: "Jaro-Winkler · TF-IDF similarity" },
  3: { name: "Embedding Similarity", color: "bg-purple-100 text-purple-800 border-purple-200", techniques: "Name embeddings · cosine similarity" },
  4: { name: "Unsupervised Clustering", color: "bg-amber-100 text-amber-800 border-amber-200", techniques: "DBSCAN density clustering" },
};

const SOURCE_COLORS: Record<string, string> = {
  fbr: "bg-green-100 text-green-800",
  excise: "bg-blue-100 text-blue-800",
  land_registry: "bg-amber-100 text-amber-800",
  utility: "bg-purple-100 text-purple-800",
  bank: "bg-teal-100 text-teal-800",
  travel: "bg-orange-100 text-orange-800",
};

export default function EntityResolution() {
  const { data: pipeline } = useGetResolutionPipeline();
  const { data: translit } = useGetTransliterationTable();
  const [queryName, setQueryName] = useState("");
  const [result, setResult] = useState<ResolveNameResult | null>(null);

  const resolveMutation = useResolveName({
    mutation: {
      onSuccess: (data) => setResult(data),
    },
  });

  const handleResolve = () => {
    if (!queryName.trim()) return;
    resolveMutation.mutate({ data: { name: queryName } });
  };

  const distData = (pipeline?.confidenceDistribution ?? []).map((b) => ({
    bucket: b.bucket,
    count: b.count,
  }));

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <GitMerge className="w-6 h-6 text-primary" />
          Entity Resolution Engine
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Unsupervised 4-level identity resolution pipeline — unifying citizen identities across FBR, Excise, Land Registry, Utility, Banking and Travel records.
        </p>
      </div>

      {/* Pipeline summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-primary text-primary-foreground">
          <CardContent className="p-5">
            <div className="text-xs opacity-80 uppercase tracking-wider font-semibold">Raw Records</div>
            <div className="text-3xl font-bold mt-1">{pipeline?.records ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Candidate Pairs</div>
            <div className="text-3xl font-bold mt-1">{pipeline?.candidatePairs ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Link Decisions</div>
            <div className="text-3xl font-bold text-primary mt-1">{pipeline?.totalDecisions ?? "—"}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Unified Identities</div>
            <div className="text-3xl font-bold text-primary mt-1">{pipeline?.clusters?.length ?? "—"}</div>
          </CardContent>
        </Card>
      </div>

      {/* 4-Level pipeline */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers3 className="w-5 h-5 text-primary" />
            4-Level Resolution Pipeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {(pipeline?.levelStats ?? []).map((lvl) => {
              const meta = LEVEL_META[lvl.level];
              return (
                <div key={lvl.level} className={`rounded-lg border p-4 ${meta?.color ?? ""}`}>
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">Level {lvl.level}</div>
                  <div className="font-bold text-sm mt-1">{lvl.name}</div>
                  <div className="text-3xl font-bold mt-2">{lvl.matched}</div>
                  <div className="text-[11px] opacity-80 mt-1">matches</div>
                  <div className="text-[11px] mt-2 font-mono opacity-90">{(lvl.techniques ?? []).join(" · ")}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live resolution demo */}
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-primary" />
              Live Identity Resolution
            </CardTitle>
            <p className="text-xs text-gray-500">
              Enter any name in English, Roman Urdu or Urdu script — e.g. <span className="font-mono">M Ahmed</span>, <span className="font-mono">Mohd Ahmad</span>, <span className="font-serif" dir="rtl">محمد احمد</span>
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="Muhammad Ahmed / محمد احمد / Mohd Ahmad..."
                value={queryName}
                onChange={(e) => setQueryName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleResolve()}
              />
              <Button onClick={handleResolve} disabled={resolveMutation.isPending} className="bg-primary text-white hover:bg-primary/90">
                {resolveMutation.isPending ? "Resolving..." : "Resolve"}
              </Button>
            </div>

            {result && (
              <>
                <div className="bg-gray-50 border rounded-md p-3 grid grid-cols-2 gap-2 text-xs">
                  <div><span className="text-gray-400">Script:</span> <span className="font-semibold uppercase">{result.query.script}</span></div>
                  <div><span className="text-gray-400">Romanized:</span> <span className="font-semibold">{result.query.romanized}</span></div>
                  <div className="col-span-2"><span className="text-gray-400">Canonical form:</span> <span className="font-mono font-semibold text-primary">{result.query.canonical}</span></div>
                </div>
                <div className="space-y-2">
                  {result.matches.map((m) => (
                    <div key={m.entityId} className="border rounded-md p-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Fingerprint className="w-4 h-4 text-primary" />
                          <span className="font-semibold text-sm">{m.canonicalName}</span>
                          {m.canonicalNameUrdu && <span className="text-gray-400 font-serif" dir="rtl">{m.canonicalNameUrdu}</span>}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-1 font-mono">
                          L{m.matchLevel} · {m.method} · JW {String((m.signals as any)?.jaro_winkler ?? "—")} · tok {String((m.signals as any)?.token_overlap ?? "—")} · emb {String((m.signals as any)?.embedding_cosine ?? "—")}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className={`text-2xl font-bold ${m.confidence >= 85 ? "text-green-600" : m.confidence >= 60 ? "text-amber-600" : "text-gray-400"}`}>{m.confidence}</div>
                        <div className="text-[10px] text-gray-400 uppercase">confidence</div>
                      </div>
                    </div>
                  ))}
                  {result.matches.length === 0 && (
                    <p className="text-sm text-gray-400 text-center py-4">No registry matches above threshold.</p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Urdu transliteration layer */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Languages className="w-5 h-5 text-primary" />
              Urdu Transliteration Layer
            </CardTitle>
            <p className="text-xs text-gray-500">Urdu · Roman Urdu · English variants normalized into one canonical token.</p>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[460px]">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b sticky top-0">
                <tr>
                  <th className="text-left p-3 font-semibold text-gray-600 text-xs uppercase tracking-wider">Observed Variants</th>
                  <th className="text-left p-3 font-semibold text-gray-600 text-xs uppercase tracking-wider">Canonical</th>
                  <th className="text-left p-3 font-semibold text-gray-600 text-xs uppercase tracking-wider">Scripts</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(translit?.examples ?? []).map((ex, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {ex.variants.map((v, j) => (
                          <span key={j} className="bg-gray-100 border px-1.5 py-0.5 rounded text-xs">{v}</span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 font-mono font-bold text-primary">{ex.canonical}</td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        {ex.scripts.map((s, j) => (
                          <Badge key={j} variant="outline" className="text-[10px]">{s}</Badge>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Unified identity clusters */}
        <Card>
          <CardHeader>
            <CardTitle>Unified Citizen Identities</CardTitle>
            <p className="text-xs text-gray-500">Each cluster fuses name variants across registries into one profile with a 0–100 confidence score.</p>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[420px]">
            <div className="divide-y">
              {(pipeline?.clusters ?? []).map((c) => (
                <div key={c.clusterId} className="p-4">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-semibold text-sm">{c.canonicalName}</span>
                    <span className={`font-mono text-sm font-bold ${c.confidence >= 90 ? "text-green-600" : "text-amber-600"}`}>{c.confidence}/100</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {c.members.map((m) => (
                      <span key={m.recordId} className={`text-[11px] px-1.5 py-0.5 rounded ${SOURCE_COLORS[m.source] ?? "bg-gray-100 text-gray-700"}`}>
                        {m.rawName} <span className="opacity-60">({m.source})</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Confidence distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Match Confidence Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-[420px]">
            {distData.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#01411C" radius={[4, 4, 0, 0]} name="Decisions" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sample decisions */}
      <Card>
        <CardHeader>
          <CardTitle>Highest-Confidence Link Decisions</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-600">Record A</th>
                <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-600">Record B</th>
                <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-600">Level</th>
                <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-600">Method</th>
                <th className="text-right p-3 text-xs uppercase tracking-wider text-gray-600">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(pipeline?.sampleDecisions ?? []).map((d, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="p-3 font-medium">{d.recordA.name}</td>
                  <td className="p-3 font-medium">{d.recordB.name}</td>
                  <td className="p-3">
                    <Badge variant="outline" className="text-[10px]">L{d.level} — {LEVEL_META[d.level]?.name ?? ""}</Badge>
                  </td>
                  <td className="p-3 font-mono text-xs text-gray-500">{d.method}</td>
                  <td className="p-3 text-right font-mono font-bold text-primary">{d.confidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
