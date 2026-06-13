import { 
  useGetComplianceTrend, 
  useGetRiskDistribution, 
  useGetStats, 
  useGetTopFlagged 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area,
  PieChart, Pie, Cell, Legend
} from "recharts";

export default function Analytics() {
  const { data: stats } = useGetStats();
  const { data: riskDist } = useGetRiskDistribution();
  const { data: topFlagged } = useGetTopFlagged({ limit: 50 });
  const { data: complianceTrend } = useGetComplianceTrend();

  const riskColors = {
    low: "#22c55e",
    medium: "#f59e0b",
    high: "#f97316",
    critical: "#dc2626"
  };

  const pieData = riskDist?.distribution?.map(d => ({
    name: d.band.charAt(0).toUpperCase() + d.band.slice(1),
    value: d.count,
    color: riskColors[d.band as keyof typeof riskColors] ?? "#888",
  })) ?? [];

  // Group top flagged by province
  const provMap: Record<string, number> = {};
  topFlagged?.forEach(item => {
    provMap[item.province] = (provMap[item.province] || 0) + 1;
  });
  const provData = Object.keys(provMap).map(k => ({ name: k, count: provMap[k] })).sort((a,b) => b.count - a.count);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <h2 className="text-2xl font-bold tracking-tight">Macro Analytics</h2>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-primary text-primary-foreground">
          <CardContent className="p-6">
            <div className="text-sm opacity-80 uppercase tracking-wider font-semibold">Total Indexed</div>
            <div className="text-4xl font-bold mt-2">{stats?.totalEntities.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="text-sm text-gray-500 uppercase tracking-wider font-semibold">National Compliance</div>
            <div className="text-4xl font-bold text-green-600 mt-2">{stats?.complianceIndex}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="text-sm text-gray-500 uppercase tracking-wider font-semibold">Leakage Estimate</div>
            <div className="text-3xl font-bold text-orange-600 mt-2 font-mono">
              PKR {stats ? Math.round(stats.revenueLeakageEst).toLocaleString() : '0'} Cr
            </div>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6">
            <div className="text-sm text-red-800 uppercase tracking-wider font-semibold">Actionable Alerts</div>
            <div className="text-4xl font-bold text-red-600 mt-2">{stats?.criticalCount.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Compliance Velocity</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {complianceTrend && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={complianceTrend} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#01411C" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#01411C" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Area type="monotone" dataKey="complianceScore" stroke="#01411C" fillOpacity={1} fill="url(#colorValue)" name="Compliance Score" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Risk Profiling Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            {pieData.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={80}
                    outerRadius={110}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Flagged Entities by Province</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={provData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#0A6B32" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
