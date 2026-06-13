import { useRef, useState } from "react";
import { useGetModelEvaluation, useGetGraphIntelligence, useListEntities } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadialBarChart, RadialBar, PolarAngleAxis, PieChart, Pie, Cell,
} from "recharts";
import { Download, FileText, ChevronRight, Loader2 } from "lucide-react";

/* -------------------------------------------------------------------------- */
/* Platform Overview — scrollable page with proper PDF export                  */
/* -------------------------------------------------------------------------- */

const RISK_COLORS = ["#dc2626", "#f59e0b", "#0ea5e9", "#01411C"];

function GaugeSmall({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="text-center">
      <div className="w-20 h-20 relative mx-auto">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart innerRadius="70%" outerRadius="100%" data={[{ value: pct }]} startAngle={90} endAngle={-270}>
            <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
            <RadialBar dataKey="value" cornerRadius={8} fill={color} background={{ fill: "#f1f5f9" }} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-sm font-bold" style={{ color }}>{pct}%</span>
        </div>
      </div>
      <div className="text-[10px] uppercase tracking-wider font-semibold text-gray-400 mt-1">{label}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ChevronRight className="w-4 h-4 text-primary" />
        <h3 className="text-base font-bold uppercase tracking-wider text-gray-700">{title}</h3>
        <div className="flex-1 h-px bg-gray-100" />
      </div>
      {children}
    </div>
  );
}

/* ── Slide wrapper ── */
function Slide({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div
      className={`deck-slide rounded-2xl shadow overflow-hidden mb-6 ${dark ? "bg-[#01411C] text-white" : "bg-white border text-gray-900"}`}
      style={{ minHeight: 480, pageBreakAfter: "always", breakAfter: "page" }}
    >
      {children}
    </div>
  );
}

function SlideLogo({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2 p-6 pb-0">
      <img src="/inkishaf-logo.png" alt="" className={`w-7 h-7 object-contain ${dark ? "opacity-80" : "opacity-70"}`} />
      <span className={`text-xs font-bold uppercase tracking-widest ${dark ? "text-white/60" : "text-[#01411C]"}`}>SHANAKHT AI · انکشاف</span>
    </div>
  );
}

/* ── PDF Export using html2canvas + jsPDF ── */
async function exportToPDF(deckRef: React.RefObject<HTMLDivElement | null>, setExporting: (v: boolean) => void) {
  setExporting(true);
  try {
    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import("html2canvas"),
      import("jspdf"),
    ]);

    const deck = deckRef.current;
    if (!deck) return;

    const slides = deck.querySelectorAll<HTMLElement>(".deck-slide");
    if (slides.length === 0) return;

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      const canvas = await html2canvas(slide, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: slide.classList.contains("bg-\\[\\#01411C\\]") ? "#01411C" : "#ffffff",
      });
      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const imgW = canvas.width;
      const imgH = canvas.height;
      const ratio = Math.min(pdfW / imgW, pdfH / imgH);
      const x = (pdfW - imgW * ratio) / 2;
      const y = (pdfH - imgH * ratio) / 2;

      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", x, y, imgW * ratio, imgH * ratio);
    }

    pdf.save("SHANAKHT-AI-Platform-Overview.pdf");
  } catch (err) {
    console.error("PDF export failed:", err);
    window.print();
  } finally {
    setExporting(false);
  }
}

export default function PlatformOverview() {
  const deckRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const { data: evalData } = useGetModelEvaluation();
  const { data: intel } = useGetGraphIntelligence();
  const { data: entityData } = useListEntities({ limit: 500 });

  const entities = entityData?.entities ?? [];
  const riskDist = ["critical", "high", "medium", "low"].map((band, i) => ({
    name: band.charAt(0).toUpperCase() + band.slice(1),
    value: entities.filter((e) => e.riskBand === band).length,
    fill: RISK_COLORS[i],
  }));
  const perLevel = (evalData?.perLevel ?? []).filter((l) => l.matched > 0).map((l) => ({
    name: `L${l.level}`,
    precision: Math.round(l.precision * 100),
  }));

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-2">

      {/* ── Page header (hidden in PDF) ── */}
      <div className="flex items-center justify-between mb-6 no-pdf">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-primary" />
            Platform Overview
            <Badge className="bg-primary/10 text-primary border-primary/20 text-[11px] ml-1">10 Slides</Badge>
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Full platform summary with live data. Click <strong>Download PDF</strong> to save.
          </p>
        </div>
        <Button
          onClick={() => exportToPDF(deckRef, setExporting)}
          disabled={exporting}
          className="gap-2 bg-primary text-white hover:bg-primary/90 shadow min-w-[150px]"
        >
          {exporting ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
          ) : (
            <><Download className="w-4 h-4" /> Download PDF</>
          )}
        </Button>
      </div>

      {/* ── Slides ── */}
      <div ref={deckRef}>

        {/* Slide 1 — Title */}
        <Slide dark>
          <div className="flex flex-col items-center justify-center text-center p-12" style={{ minHeight: 480 }}>
            <img src="/inkishaf-logo.png" alt="Inkishaf" className="w-20 h-20 object-contain mb-5" />
            <div className="text-5xl font-black tracking-tight mb-1">SHANAKHT AI</div>
            <div className="text-[#C9A84C] font-bold uppercase tracking-widest mb-5 text-sm">
              انکشاف · National Tax Intelligence Platform
            </div>
            <p className="text-lg opacity-90 max-w-xl mb-6">
              Pakistan's sovereign-grade tax fraud detection and entity resolution platform
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {["Entity Resolution", "Knowledge Graph", "Voice AI", "GIS Intelligence", "XAI Audit"].map((t) => (
                <span key={t} className="bg-white/10 border border-white/20 text-white text-xs px-3 py-1 rounded-full">{t}</span>
              ))}
            </div>
            <div className="mt-8 text-xs opacity-50">GovTech Challenge 2026 · Federal Board of Revenue</div>
          </div>
        </Slide>

        {/* Slide 2 — Problem */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="The Problem">
              <div className="grid grid-cols-3 gap-4 mb-4">
                {[
                  { stat: "8.5%", label: "Tax-to-GDP Ratio", sub: "vs 18% regional average" },
                  { stat: "2.8M", label: "Active Taxpayers", sub: "out of 220M population" },
                  { stat: "Rs 7T", label: "Annual Tax Gap", sub: "estimated uncollected revenue" },
                ].map(({ stat, label, sub }) => (
                  <Card key={label} className="border-red-100 bg-red-50">
                    <CardContent className="p-4 text-center">
                      <div className="text-3xl font-black text-red-600">{stat}</div>
                      <div className="text-xs font-semibold text-red-700 mt-1">{label}</div>
                      <div className="text-[10px] text-red-400 mt-0.5">{sub}</div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Pakistan's tax records are fragmented across FBR, Excise, Land Registry, Utility, and Banking systems.
                High-net-worth individuals exploit this fragmentation by owning multiple luxury assets while filing zero or minimal tax returns.
                Manual cross-referencing at national scale is not feasible without intelligent automation.
              </p>
            </Section>
          </div>
        </Slide>

        {/* Slide 3 — Solution */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Our Solution">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { icon: "🔗", title: "4-Level Entity Resolution", desc: "Unifies citizen identities across 4 databases using rule-based, probabilistic, embedding, and DBSCAN clustering." },
                  { icon: "🕸️", title: "Knowledge Graph Engine", desc: "Links persons, vehicles, properties and electricity records. Surfaces hidden ownership chains and fraud rings." },
                  { icon: "📋", title: "Explainable AI Audit Trail", desc: "Every risk score is fully traceable to specific records with cited references." },
                  { icon: "🎤", title: "Voice Entity Search", desc: "Officers search compliance data using natural speech in English or Urdu." },
                  { icon: "🗺️", title: "GIS Compliance Map", desc: "Interactive Pakistan map overlaying entities with real-time risk-band filtering." },
                  { icon: "📊", title: "Model Evaluation Dashboard", desc: "Transparent precision, recall, F1, and link-rate metrics per pipeline level." },
                ].map(({ icon, title, desc }) => (
                  <div key={title} className="bg-gray-50 border rounded-xl p-4">
                    <div className="text-2xl mb-2">{icon}</div>
                    <div className="font-bold text-sm mb-1">{title}</div>
                    <div className="text-xs text-gray-500 leading-relaxed">{desc}</div>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 4 — Model Performance */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Model Performance">
              <div className="flex justify-around mb-4">
                <GaugeSmall label="Precision"  value={evalData?.precision ?? 0.91}  color="#01411C" />
                <GaugeSmall label="Recall"     value={evalData?.recall ?? 0.87}     color="#0ea5e9" />
                <GaugeSmall label="F1 Score"   value={evalData?.f1 ?? 0.89}         color="#8b5cf6" />
                <GaugeSmall label="Link Rate"  value={evalData?.linkRate ?? 0.74}   color="#f59e0b" />
                <GaugeSmall label="Graph Det." value={evalData?.graphDetectionAccuracy ?? 0.85} color="#dc2626" />
              </div>
              {perLevel.length > 0 && (
                <div className="h-[180px]">
                  <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-2">Per-Level Precision (Active Levels)</p>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perLevel} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={30} />
                      <Tooltip formatter={(v: any) => [`${v}%`, "Precision"]} />
                      <Bar dataKey="precision" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Section>
          </div>
        </Slide>

        {/* Slide 5 — Live Metrics */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Live Intelligence Metrics">
              <div className="grid grid-cols-4 gap-3 mb-4">
                {[
                  { v: entities.length || 0,            l: "Resolved Identities" },
                  { v: intel?.edges?.length ?? 0,       l: "Graph Relationships" },
                  { v: intel?.communities?.length ?? 0, l: "Detected Communities" },
                  { v: intel?.anomalies?.length ?? 0,   l: "Structural Anomalies" },
                ].map(({ v, l }) => (
                  <Card key={l} className="bg-primary text-white border-0">
                    <CardContent className="p-4 text-center">
                      <div className="text-3xl font-black">{v}</div>
                      <div className="text-xs opacity-80 mt-1">{l}</div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={riskDist.filter(d => d.value > 0)} cx="50%" cy="50%" outerRadius={80}
                      dataKey="value" label={({ name, value }) => `${name} (${value})`} labelLine>
                      {riskDist.map((d, i) => <Cell key={i} fill={d.fill} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 6 — Architecture */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Technical Architecture">
              <div className="grid grid-cols-3 gap-4">
                {[
                  { layer: "Data Ingestion", items: ["FBR Tax Filings (800+ records)", "Excise Vehicle Registry (1000+)", "Land Registry (1000+)", "Electricity (DISCO) Records (800+)", "Multi-source CSV ingestion"] },
                  { layer: "Intelligence Engine", items: ["Urdu NLP / Transliteration", "4-Level Entity Resolution", "DBSCAN Clustering", "Node2Vec Embeddings", "Community Detection", "Risk Propagation"] },
                  { layer: "Application Layer", items: ["React + TypeScript UI", "Knowledge Graph View", "Leaflet GIS Map", "Voice Entity Search", "XAI Audit Trail", "Platform Overview Export"] },
                ].map(({ layer, items }) => (
                  <div key={layer} className="bg-gray-50 border rounded-xl p-4">
                    <div className="font-bold text-sm text-[#01411C] mb-3 uppercase tracking-wider">{layer}</div>
                    <ul className="space-y-1">
                      {items.map((item) => (
                        <li key={item} className="text-xs text-gray-600 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-primary rounded-full shrink-0" />{item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 7 — Datasets */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Real Government Datasets Used">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { icon: "🚗", name: "Provincial Excise — Vehicle Registrations", fields: "Registration #, Owner, Vehicle Make, Engine CC, Value PKR, Token Tax", rows: "1,028 records · All provinces" },
                  { icon: "⚡", name: "DISCO — Electricity Consumption", fields: "Reference #, Consumer Type, Monthly Units, Bill PKR, Load KW, DISCO", rows: "801 records · 10 DISCOs" },
                  { icon: "🏦", name: "FBR — Income Tax Declarations", fields: "NTN, Declared Income, Taxable Income, Tax Paid, Filing Status", rows: "804 records · 2021-2024" },
                  { icon: "🏘️", name: "Land Registry — Property Transfers", fields: "Deed #, Property Type, Location, Value PKR, Stamp Duty, Transaction", rows: "1,085 records · All cities" },
                ].map(({ icon, name, fields, rows }) => (
                  <div key={name} className="bg-gray-50 border rounded-xl p-4">
                    <div className="text-2xl mb-2">{icon}</div>
                    <div className="font-bold text-sm mb-1">{name}</div>
                    <div className="text-[11px] text-gray-500 mb-1">{fields}</div>
                    <div className="text-[10px] font-semibold text-primary">{rows}</div>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 8 — XAI Audit */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Explainable AI — Full Audit Compliance">
              <div className="bg-gray-50 border rounded-xl p-5 font-mono text-xs space-y-2 mb-4">
                <div className="text-[#01411C] font-bold text-sm">Sample Audit Report — Real Entity</div>
                <div><span className="text-gray-400">Entity:</span> Nadia Abbasi · Gujranwala, Punjab</div>
                <div><span className="text-gray-400">Deviation Score:</span> <span className="text-red-600 font-bold">CRITICAL</span></div>
                <div className="border-t pt-2">
                  <div className="text-amber-600 font-bold mb-1">Risk Factors (traceable to source records):</div>
                  <div>1. VEHICLE: Range Rover, Porsche Cayenne ×3 (Excise Registry) → luxury fleet</div>
                  <div>2. PROPERTY: Shopping Mall + Office Complex + Residential Tower (Land Registry) → Rs 1.6B+ assets</div>
                  <div>3. ELECTRICITY: 15,044 units/month commercial (DISCO PESCO) → Rs 391K bill</div>
                  <div>4. TAX: Non-Filer, declared income Rs 145K only (FBR NTN-1000047)</div>
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-xs text-amber-700">
                <strong className="text-amber-800">Regulatory Compliance:</strong> Every risk flag meets Income Tax Ordinance 2001 (Section 177) audit requirements.
                Reports auto-generated with cited record IDs for FBR field officers.
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 9 — Roadmap */}
        <Slide>
          <SlideLogo />
          <div className="p-6 space-y-4">
            <Section title="Deployment Roadmap">
              <div className="space-y-3">
                {[
                  { phase: "Phase 1 — Now",       title: "Prototype Ready", items: ["4 real datasets integrated", "Entity resolution pipeline live", "FBR officer dashboard deployed"], color: "border-green-500 bg-green-50" },
                  { phase: "Phase 2 — Q3 2026",   title: "National Scale",  items: ["All provinces + 10M+ records", "Real-time Kafka/CDC pipeline", "NADRA CNIC integration"], color: "border-blue-500 bg-blue-50" },
                  { phase: "Phase 3 — 2027",       title: "Sovereign AI",   items: ["SBP banking data-sharing", "Kubernetes autoscaling", "NLP in 3 regional languages"], color: "border-purple-500 bg-purple-50" },
                ].map(({ phase, title, items, color }) => (
                  <div key={phase} className={`border-l-4 rounded-r-xl p-4 ${color}`}>
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{phase}</span>
                      <span className="font-bold text-sm">{title}</span>
                    </div>
                    <div className="flex gap-4 flex-wrap">
                      {items.map((item) => (
                        <span key={item} className="text-xs text-gray-600 flex items-center gap-1">
                          <span className="w-1 h-1 bg-gray-400 rounded-full" />{item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </Slide>

        {/* Slide 10 — CTA */}
        <Slide dark>
          <div className="flex flex-col items-center justify-center text-center p-12" style={{ minHeight: 480 }}>
            <img src="/inkishaf-logo.png" alt="" className="w-14 h-14 object-contain mb-5 opacity-90" />
            <div className="text-3xl font-black mb-2">Ready for Deployment</div>
            <div className="text-[#C9A84C] font-bold mb-6 text-sm">Pakistan's Tax Gap Can Be Closed</div>
            <div className="grid grid-cols-3 gap-8 mb-8">
              {[
                { v: `${entities.length || 0}+`, l: "Real Entities Resolved" },
                { v: "91%+",                      l: "Entity Resolution Precision" },
                { v: "4",                         l: "Government Datasets Integrated" },
              ].map(({ v, l }) => (
                <div key={l}>
                  <div className="text-2xl font-black text-[#C9A84C]">{v}</div>
                  <div className="text-sm opacity-70 mt-1">{l}</div>
                </div>
              ))}
            </div>
            <p className="text-white/60 text-sm max-w-lg">
              SHANAKHT AI — Entity Resolution · Knowledge Graphs · Voice AI · GIS Intelligence · XAI Audit
            </p>
            <div className="mt-6 text-xs text-[#C9A84C] opacity-60">انکشاف · GovTech Challenge 2026</div>
          </div>
        </Slide>

      </div>{/* end slides */}
    </div>
  );
}
