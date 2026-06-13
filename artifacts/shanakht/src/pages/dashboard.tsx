import { useLocation } from "wouter";
import { 
  useGetStats, 
  useGetRiskDistribution, 
  useGetTopFlagged, 
  useGetComplianceTrend 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { Users, Link as LinkIcon, FileX, AlertTriangle, TrendingDown, Activity } from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line,
  Cell
} from "recharts";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { data: stats } = useGetStats();
  const { data: riskDist } = useGetRiskDistribution();
  const { data: topFlagged } = useGetTopFlagged({ limit: 10 });
  const { data: complianceTrend } = useGetComplianceTrend();

  const formatCurrency = (val: number) => {
    const crore = val / 10000000;
    return `PKR ${crore.toFixed(1)} Cr`;
  };

  const riskColors: Record<string, string> = {
    low: "#22c55e",
    medium: "#f59e0b",
    high: "#f97316",
    critical: "#dc2626"
  };

  const riskChartData = riskDist?.distribution?.map(d => ({
    name: d.band.charAt(0).toUpperCase() + d.band.slice(1),
    value: d.count,
    color: riskColors[d.band] ?? "#888",
  })) ?? [];

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Intelligence Command Center</h2>
      
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard title="Total Entities" value={stats?.totalEntities.toLocaleString()} icon={Users} />
        <StatCard title="Linked Entities" value={stats?.linkedEntities.toLocaleString()} icon={LinkIcon} />
        <StatCard title="Non-Filers" value={stats?.nonFilers.toLocaleString()} icon={FileX} />
        <StatCard title="Critical Alerts" value={stats?.criticalCount.toLocaleString()} icon={AlertTriangle} className="text-red-600" />
        <StatCard title="Revenue Leakage Est." value={stats ? formatCurrency(stats.revenueLeakageEst) : "-"} icon={TrendingDown} className="text-orange-600" />
        <StatCard title="Compliance Index" value={stats ? `${stats.complianceIndex}%` : "-"} icon={Activity} className="text-green-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Distribution Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Risk Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            {riskChartData.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskChartData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" />
                  <Tooltip />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {riskChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Compliance Trend Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Compliance Trend (Last 12 Months)</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            {complianceTrend && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={complianceTrend} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Line type="monotone" dataKey="complianceScore" stroke="#01411C" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Compliance Score" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Flagged Entities */}
      <Card>
        <CardHeader>
          <CardTitle>Top Flagged Entities</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50">
                <tr>
                  <th className="px-4 py-3">Entity Name</th>
                  <th className="px-4 py-3">Province</th>
                  <th className="px-4 py-3">Deviation Score</th>
                  <th className="px-4 py-3">Risk Band</th>
                </tr>
              </thead>
              <tbody>
                {topFlagged?.map((entity) => (
                  <tr 
                    key={entity.id} 
                    onClick={() => setLocation(`/investigations/${entity.id}`)}
                    className="border-b hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-gray-900">{entity.canonicalName}</td>
                    <td className="px-4 py-3">{entity.province}</td>
                    <td className="px-4 py-3 font-mono font-bold">{entity.score}</td>
                    <td className="px-4 py-3">
                      <RiskBadge level={entity.riskBand} />
                    </td>
                  </tr>
                ))}
                {!topFlagged?.length && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-gray-500">No entities found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, className }: { title: string, value?: string, icon: any, className?: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className={`text-2xl font-bold mt-1 ${className || 'text-gray-900'}`}>{value || "..."}</p>
        </div>
        <div className={`p-3 rounded-full bg-gray-100`}>
          <Icon className={`w-5 h-5 ${className || 'text-gray-600'}`} />
        </div>
      </CardContent>
    </Card>
  );
}
