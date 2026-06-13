import { useRoute, useLocation } from "wouter";
import { 
  useGetEntity, 
  useGetEntityScore, 
  useGetEntityAuditTrail, 
  useCreateCase 
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { ScoreGauge } from "@/components/ui/ScoreGauge";
import { Bot, FileText, MapPin, Database, Server, Fingerprint, ArrowLeft, Link2, Gauge, GitBranch, Lightbulb, Layers } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function InvestigationDetail() {
  const [, params] = useRoute("/investigations/:id");
  const [, setLocation] = useLocation();
  const id = Number(params?.id);
  const { toast } = useToast();

  const { data: entity, isLoading: entityLoading } = useGetEntity(id, { query: { enabled: !!id } as any });
  const { data: score } = useGetEntityScore(id, { query: { enabled: !!id } as any });
  const { data: auditTrail } = useGetEntityAuditTrail(id, { query: { enabled: !!id } as any });
  
  const createCase = useCreateCase({
    mutation: {
      onSuccess: () => {
        toast({ title: "Case Created", description: "Case has been successfully created. Redirecting to Reports." });
        setLocation("/reports");
      },
      onError: () => {
        toast({ title: "Case exists", description: "A case already exists for this entity." });
        setLocation("/reports");
      }
    }
  });

  if (entityLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-96">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 text-sm">Loading entity profile...</p>
        </div>
      </div>
    );
  }

  if (!entity) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-500">Entity not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => setLocation("/investigations")}>
          Back to Investigations
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Back */}
      <button 
        onClick={() => setLocation("/investigations")} 
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-primary transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Investigations
      </button>

      {/* Header Profile */}
      <div className="bg-white rounded-lg p-6 shadow-sm border flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl font-bold">{entity.canonicalName}</h1>
            {entity.canonicalNameUrdu && (
              <span className="text-2xl text-gray-400 font-serif" dir="rtl">{entity.canonicalNameUrdu}</span>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm text-gray-600 mt-2">
            {entity.cnic && (
              <div className="flex items-center gap-1.5 bg-gray-100 px-2.5 py-1 rounded-md font-mono border">
                <Fingerprint className="w-4 h-4" />
                {entity.cnic}
              </div>
            )}
            <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-md border border-blue-100">
              <MapPin className="w-4 h-4" />
              {entity.province}
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button 
            variant="outline" 
            className="border-primary text-primary hover:bg-primary/5"
            onClick={() => setLocation(`/ai-investigator?entityId=${id}`)}
          >
            <Bot className="w-4 h-4 mr-2" />
            Ask AI Investigator
          </Button>
          <Button 
            onClick={() => createCase.mutate({ id })}
            disabled={createCase.isPending}
            className="bg-primary text-white hover:bg-primary/90"
          >
            <FileText className="w-4 h-4 mr-2" />
            {createCase.isPending ? "Creating..." : "Create Case Dossier"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Col - Score */}
        <div className="md:col-span-3 space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-500 font-medium uppercase tracking-wider text-center">
                Deviation Score
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center pt-4 pb-6">
              <ScoreGauge score={entity.score} className="mb-4" />
              <RiskBadge level={entity.riskBand} className="px-4 py-1 text-sm" />
              {score && (
                <p className="text-xs text-gray-400 mt-3 text-center">
                  Computed {new Date(score.computedAt).toLocaleDateString()}
                </p>
              )}
            </CardContent>
          </Card>

          {auditTrail?.summary && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-gray-700">{auditTrail.summary}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Center - Audit Trail */}
        <div className="md:col-span-5">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="w-5 h-5 text-primary" />
                Explainable AI Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {(auditTrail?.items ?? []).map((item, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                      {index + 1}
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-sm text-gray-800">{item.explanation}</span>
                        <span className="font-mono text-xs text-red-600 font-bold ml-2 whitespace-nowrap">+{item.contribution} pts</span>
                      </div>
                      <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-gradient-to-r from-amber-400 to-red-500 rounded-full" 
                          style={{ width: `${Math.min(item.contribution, 100)}%` }}
                        />
                      </div>
                      {item.recordRef && (
                        <span className="text-[10px] uppercase font-mono bg-gray-100 border text-gray-500 px-1.5 py-0.5 rounded inline-block">
                          {item.recordRef}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {(auditTrail?.items ?? []).length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-8">Audit trail loading...</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right - Linked Records */}
        <div className="md:col-span-4">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="w-5 h-5 text-primary" />
                Linked Records ({entity.linkedRecords?.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-y-auto max-h-[500px]">
              <div className="divide-y">
                {(entity.linkedRecords ?? []).map((record, i) => (
                  <div key={i} className="p-4 hover:bg-gray-50 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wider
                        ${record.source === 'fbr' ? 'bg-green-100 text-green-800' :
                          record.source === 'excise' ? 'bg-blue-100 text-blue-800' :
                          record.source === 'land_registry' ? 'bg-amber-100 text-amber-800' :
                          'bg-purple-100 text-purple-800'}`}
                      >
                        {record.source.replace('_', ' ')}
                      </span>
                      <span className="text-xs font-mono text-gray-500">
                        {Math.round(record.matchConfidence * 100)}% match
                      </span>
                    </div>
                    <p className="font-medium text-sm mb-1">{record.rawName}</p>
                    <p className="text-xs text-gray-500 font-mono bg-gray-100 inline-block px-1.5 py-0.5 rounded border">
                      {record.matchMethod}
                    </p>
                    {record.payload && Object.keys(record.payload).length > 0 && (
                      <div className="mt-3 space-y-1">
                        {Object.entries(record.payload).slice(0, 4).map(([k, v]) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="text-gray-400">{k.replace(/_/g, ' ')}:</span>
                            <span className="font-medium truncate max-w-[150px] text-right">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {(entity.linkedRecords ?? []).length === 0 && (
                  <div className="p-8 text-center text-gray-400 text-sm">No linked records</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Explainable AI — Deep Transparency Panel (additive enhancement) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* AI Reasoning + Confidence */}
        <div className="md:col-span-4 space-y-6">
          {auditTrail?.reasoningSummary && (
            <Card className="border-primary/30">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Lightbulb className="w-4 h-4 text-primary" />
                  AI Reasoning Summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-gray-700">{auditTrail.reasoningSummary}</p>
              </CardContent>
            </Card>
          )}

          {auditTrail?.confidenceLevel && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Gauge className="w-4 h-4 text-primary" />
                  Resolution Confidence
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-end gap-2 mb-2">
                  <span className="text-4xl font-bold text-primary">{auditTrail.confidenceLevel.overall}</span>
                  <span className="text-sm text-gray-500 mb-1">/ 100 — {auditTrail.confidenceLevel.label}</span>
                </div>
                <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-3">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${auditTrail.confidenceLevel.overall}%` }} />
                </div>
                <p className="text-xs text-gray-500">{auditTrail.confidenceLevel.basis}</p>
              </CardContent>
            </Card>
          )}

          {(auditTrail?.graphPath ?? []).length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <GitBranch className="w-4 h-4 text-primary" />
                  Graph Path
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1">
                  {(auditTrail?.graphPath ?? []).map((step, i) => (
                    <div key={i}>
                      {step.relationship && (
                        <div className="flex items-center gap-2 pl-4 py-0.5">
                          <span className="text-[10px] font-mono text-gray-400">│ {step.relationship}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                        <span className="text-sm font-medium">{step.node}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Contributing Features — exact factor contributions */}
        <div className="md:col-span-4">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                Contributing Features
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {(auditTrail?.contributingFeatures ?? []).map((f, i) => (
                  <div key={i}>
                    <div className="flex justify-between items-baseline mb-1">
                      <span className="text-sm font-semibold text-gray-800 capitalize">{f.feature.replace(/_/g, ' ')}</span>
                      <span className="font-mono text-xs text-gray-600">
                        {f.points} pts <span className="text-gray-400">(w={f.weight})</span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-1">
                      <div className="h-full bg-primary/80 rounded-full" style={{ width: `${Math.min(100, f.rawSignal)}%` }} />
                    </div>
                    <p className="text-[11px] text-gray-500">{f.description}</p>
                  </div>
                ))}
                {(auditTrail?.contributingFeatures ?? []).length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-8">Feature attribution loading...</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Evidence Chain */}
        <div className="md:col-span-4">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link2 className="w-5 h-5 text-primary" />
                Evidence Chain
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-y-auto max-h-[480px]">
              <div className="divide-y">
                {(auditTrail?.evidenceChain ?? []).map((ev, i) => (
                  <div key={i} className="p-4">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">{ev.source.replace('_', ' ')}</span>
                      <span className="text-xs font-mono text-gray-500">{Math.round(ev.matchConfidence * 100)}%</span>
                    </div>
                    <p className="text-sm font-medium">{ev.rawName}</p>
                    <div className="flex justify-between items-center mt-1">
                      <span className="text-[10px] font-mono bg-gray-100 border text-gray-500 px-1.5 py-0.5 rounded">{ev.matchMethod}</span>
                      <span className="text-[10px] text-gray-400 font-mono">{ev.recordId}</span>
                    </div>
                  </div>
                ))}
                {(auditTrail?.evidenceChain ?? []).length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-8">No evidence records</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
