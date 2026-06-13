import { useGetIndustryApplicability } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Landmark, Building2, Banknote, ShieldAlert, Users2, Network, ArrowRight } from "lucide-react";

const DOMAIN_ICONS: Record<string, any> = {
  "Shell Company Detection": Building2,
  "Money Laundering Patterns": Banknote,
  "KYC Violation Screening": ShieldAlert,
  "Fraud Ring Detection": Users2,
  "Beneficial Ownership Mapping": Network,
};

export default function IndustryApplications() {
  const { data } = useGetIndustryApplicability();

  const shellCompanies = (data?.shellCompanies ?? []) as any[];
  const fraudRings = (data?.fraudRings ?? []) as any[];
  const kycFindings = (data?.kycFindings ?? []) as any[];
  const transferChains = (data?.transferChains ?? []) as any[];
  const ownershipNetworks = (data?.ownershipNetworks ?? []) as any[];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Landmark className="w-6 h-6 text-primary" />
          AML / KYC Industry Applicability
        </h2>
        <p className="text-sm text-gray-500 mt-1">Future Deployment Capability — banking financial-crime detection on the same entity resolution and graph intelligence engine.</p>
      </div>

      {/* Deployment note */}
      <Card className="border-primary/40 bg-primary/5">
        <CardContent className="p-5">
          <Badge className="bg-primary text-white mb-2">Future Deployment Capability</Badge>
          <p className="text-sm leading-relaxed text-gray-700">{data?.deploymentNote}</p>
        </CardContent>
      </Card>

      {/* Capability cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {(data?.capabilities ?? []).map((cap, i) => {
          const Icon = DOMAIN_ICONS[cap.domain as string] ?? Landmark;
          return (
            <Card key={i}>
              <CardContent className="p-5">
                <Icon className="w-7 h-7 text-primary mb-3" />
                <div className="text-3xl font-bold text-primary">{String(cap.count)}</div>
                <div className="font-semibold text-sm mt-1">{String(cap.domain)}</div>
                <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">{String(cap.description)}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shell companies */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary" />
              Shell Company Indicators
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[380px]">
            <div className="divide-y">
              {shellCompanies.map((sc, i) => (
                <div key={i} className="p-4">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-semibold text-sm">{sc.business}</span>
                    <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700 border-red-200">
                      Network risk {sc.avgNetworkRisk}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5 my-2">
                    {(sc.linkedEntities ?? []).map((e: any) => (
                      <span key={e.id} className="text-[11px] bg-gray-100 border px-1.5 py-0.5 rounded">{e.name}</span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">{sc.indicator}</p>
                </div>
              ))}
              {shellCompanies.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No shell company patterns detected.</p>}
            </div>
          </CardContent>
        </Card>

        {/* Fraud rings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users2 className="w-5 h-5 text-red-600" />
              Fraud Ring Detection
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[380px]">
            <div className="divide-y">
              {fraudRings.map((fr, i) => (
                <div key={i} className="p-4">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-semibold text-sm">Community #{fr.communityId}</span>
                    <div className="flex gap-2">
                      <Badge variant="outline" className="text-[10px]">{fr.size} members</Badge>
                      <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700 border-red-200">avg risk {fr.avgRisk}</Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 my-2">
                    {(fr.members ?? []).map((m: any) => (
                      <span key={m.id} className="text-[11px] bg-red-50 border border-red-100 text-red-800 px-1.5 py-0.5 rounded">{m.name}</span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">{fr.indicator}</p>
                </div>
              ))}
              {fraudRings.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No fraud rings detected.</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Transfer chains */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Banknote className="w-5 h-5 text-primary" />
              Money-Flow Chains
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[340px]">
            <div className="divide-y">
              {transferChains.map((tc, i) => (
                <div key={i} className="p-4">
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className="font-semibold">{tc.from?.name}</span>
                    {(tc.to ?? []).map((t: any) => (
                      <span key={t.id} className="flex items-center gap-1">
                        <ArrowRight className="w-3.5 h-3.5 text-red-500" />
                        <span className="font-medium">{t.name}</span>
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-1.5">{tc.indicator}</p>
                </div>
              ))}
              {transferChains.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No transfer chains.</p>}
            </div>
          </CardContent>
        </Card>

        {/* KYC findings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              KYC Screening Findings
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[340px]">
            <div className="divide-y">
              {kycFindings.map((kf, i) => (
                <div key={i} className="p-4">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm">{kf.name}</span>
                    <span className="font-mono text-sm font-bold text-amber-600">{kf.anomalyScore}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{kf.indicator}</p>
                </div>
              ))}
              {kycFindings.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No KYC findings.</p>}
            </div>
          </CardContent>
        </Card>

        {/* Ownership networks */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="w-5 h-5 text-indigo-600" />
              Beneficial Ownership
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-y-auto max-h-[340px]">
            <div className="divide-y">
              {ownershipNetworks.map((on, i) => (
                <div key={i} className="p-4">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-semibold text-sm">Network #{on.communityId}</span>
                    <Badge variant="outline" className="text-[10px]">{on.size} entities</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5 my-2">
                    {(on.members ?? []).map((m: any) => (
                      <span key={m.id} className="text-[11px] bg-indigo-50 border border-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded">{m.name}</span>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">{on.indicator}</p>
                </div>
              ))}
              {ownershipNetworks.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No ownership networks.</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
