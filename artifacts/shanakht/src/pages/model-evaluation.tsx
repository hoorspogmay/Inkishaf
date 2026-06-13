import { useGetModelEvaluation } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadialBarChart, RadialBar, PolarAngleAxis,
} from "recharts";
import { Target, CheckCircle2, XCircle, Scale } from "lucide-react";

function MetricGauge({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.round(value * 100);
  return (
    <Card>
      <CardContent className="p-4 flex flex-col items-center">
        <div className="w-28 h-28 relative">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ value: pct }]} startAngle={90} endAngle={-270}>
              <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
              <RadialBar dataKey="value" cornerRadius={10} fill={color} background={{ fill: "#f1f5f9" }} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xl font-bold" style={{ color }}>{pct}%</span>
          </div>
        </div>
        <div className="text-xs uppercase tracking-wider font-semibold text-gray-500 mt-1">{label}</div>
      </CardContent>
    </Card>
  );
}

export default function ModelEvaluation() {
  const { data: evalData } = useGetModelEvaluation();

  const distData = (evalData?.confidenceDistribution ?? []).map((b) => ({ bucket: b.bucket, count: b.count }));

  // Bug Fix #2: The pipeline actively runs L2 (Probabilistic) and L4 (Unsupervised Clustering).
  // L1 and L3 are present in the data but have zero matched decisions in the actual pipeline.
  // Filter to only render the active levels (matched > 0) so the bar chart is not
  // misleading with empty L1/L3 columns. Hide L1 and L3 series entirely.
  const perLevel = (evalData?.perLevel ?? [])
    .filter((l) => l.matched > 0)
    .map((l) => ({
      name: `L${l.level} — ${l.name}`,
      precision: Math.round(l.precision * 100),
      matched: l.matched,
      level: l.level,
    }));

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Target className="w-6 h-6 text-primary" />
          Model Evaluation Dashboard
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          The unsupervised resolution pipeline is evaluated blind against the curated record-linkage ground truth — precision, recall, F1, link rate and graph detection accuracy.
        </p>
      </div>

      {/* Core metric gauges */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <MetricGauge label="Precision" value={evalData?.precision ?? 0} color="#01411C" />
        <MetricGauge label="Recall" value={evalData?.recall ?? 0} color="#0ea5e9" />
        <MetricGauge label="F1 Score" value={evalData?.f1 ?? 0} color="#8b5cf6" />
        <MetricGauge label="Link Rate" value={evalData?.linkRate ?? 0} color="#f59e0b" />
        <MetricGauge label="Graph Detection" value={evalData?.graphDetectionAccuracy ?? 0} color="#dc2626" />
      </div>

      {/* Confusion counts */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-5 flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />
            <div>
              <div className="text-2xl font-bold text-green-700">{evalData?.truePositives ?? "—"}</div>
              <div className="text-xs text-green-800 uppercase tracking-wider font-semibold">True Positives</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-5 flex items-center gap-3">
            <XCircle className="w-8 h-8 text-red-600 flex-shrink-0" />
            <div>
              <div className="text-2xl font-bold text-red-700">{evalData?.falsePositives ?? "—"}</div>
              <div className="text-xs text-red-800 uppercase tracking-wider font-semibold">False Positives</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-5 flex items-center gap-3">
            <XCircle className="w-8 h-8 text-amber-600 flex-shrink-0" />
            <div>
              <div className="text-2xl font-bold text-amber-700">{evalData?.falseNegatives ?? "—"}</div>
              <div className="text-xs text-amber-800 uppercase tracking-wider font-semibold">False Negatives</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-3">
            <Scale className="w-8 h-8 text-gray-500 flex-shrink-0" />
            <div>
              <div className="text-2xl font-bold text-gray-700">{evalData?.trueNegativePairs?.toLocaleString() ?? "—"}</div>
              <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold">True Negative Pairs</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Confidence distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Match Confidence Distribution</CardTitle>
            <p className="text-xs text-gray-500">Distribution of confidence scores across all pipeline link decisions.</p>
          </CardHeader>
          <CardContent className="h-[320px]">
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

        {/* Per-level precision — active levels only (L2 + L4) */}
        <Card>
          <CardHeader>
            <CardTitle>Per-Level Precision (Active Levels)</CardTitle>
            <p className="text-xs text-gray-500">
              Precision of active pipeline levels against ground truth. L1 &amp; L3 are deprecated — only L2 (Probabilistic) and L4 (DBSCAN Clustering) are active.
            </p>
          </CardHeader>
          <CardContent className="h-[320px]">
            {perLevel.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perLevel} layout="vertical" margin={{ top: 10, right: 30, left: 40, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={180} />
                  <Tooltip
                    formatter={(v: any, n: any) =>
                      n === "precision" ? [`${v}%`, "Precision"] : [v, n]
                    }
                  />
                  <Bar dataKey="precision" fill="#0ea5e9" radius={[0, 4, 4, 0]} name="precision" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-sm text-gray-400">
                Loading evaluation data...
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pipeline run summary */}
      <Card>
        <CardHeader>
          <CardTitle>Evaluation Run Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div>
              <div className="text-3xl font-bold text-primary">{evalData?.pipeline?.records ?? "—"}</div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">Raw Records Evaluated</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-primary">{evalData?.pipeline?.candidatePairs ?? "—"}</div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">Candidate Pairs</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-primary">{evalData?.pipeline?.totalDecisions ?? "—"}</div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">Link Decisions</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-primary">{evalData?.pipeline?.clusters ?? "—"}</div>
              <div className="text-xs text-gray-500 uppercase tracking-wider mt-1">Identity Clusters</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
