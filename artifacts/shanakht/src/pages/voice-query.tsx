import { useState, useRef, useCallback } from "react";
import { useListEntities } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { Mic, MicOff, Search, Zap, AlertCircle, CheckCircle2, Globe } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Multi-language query parser (English + Urdu)                                */
/* -------------------------------------------------------------------------- */

interface ParsedQuery {
  engineCc?: number;
  taxStatus?: "zero" | "filer" | "non-filer";
  province?: string;
  riskBand?: "low" | "medium" | "high" | "critical";
  rawText: string;
  lang: "en" | "ur";
}

const PROVINCE_KEYWORDS: Record<string, string> = {
  punjab: "Punjab", lahore: "Punjab", faisalabad: "Punjab", rawalpindi: "Punjab",
  sindh: "Sindh", karachi: "Sindh", hyderabad: "Sindh",
  kpk: "KPK", khyber: "KPK", peshawar: "KPK",
  balochistan: "Balochistan", quetta: "Balochistan",
  islamabad: "Islamabad",
  گلگت: "Gilgit", کراچی: "Sindh", لاہور: "Punjab", اسلام‌آباد: "Islamabad",
};

function parseQuery(text: string, lang: "en" | "ur"): ParsedQuery {
  const lower = text.toLowerCase();
  const parsed: ParsedQuery = { rawText: text, lang };

  // Engine CC
  const ccMatch = lower.match(/(\d[\d,]+)\s*cc/);
  if (ccMatch) parsed.engineCc = parseInt(ccMatch[1].replace(/,/g, ""), 10);
  if (lower.includes("teen hazaar") || lower.includes("3000")) parsed.engineCc = 3000;
  if (lower.includes("do hazaar") || lower.includes("2000")) parsed.engineCc = 2000;
  if (lower.includes("ek hazaar") || lower.includes("1000")) parsed.engineCc = 1000;

  // Tax status — English + Urdu keywords
  if (lower.includes("zero tax") || lower.includes("zero return") || lower.includes("nil") ||
      lower.includes("zero fil") || lower.includes("sifar") || lower.includes("صفر")) {
    parsed.taxStatus = "zero";
  } else if (lower.includes("non filer") || lower.includes("non-filer") || lower.includes("naan filer") ||
             lower.includes("not filed") || lower.includes("no return") || lower.includes("غیر فائلر")) {
    parsed.taxStatus = "non-filer";
  } else if (lower.includes("filer") || lower.includes("tax return") || lower.includes("filed") ||
             lower.includes("فائلر")) {
    parsed.taxStatus = "filer";
  }

  // Province — English + Urdu
  for (const [kw, prov] of Object.entries(PROVINCE_KEYWORDS)) {
    if (lower.includes(kw)) { parsed.province = prov; break; }
  }

  // Risk band
  if (lower.includes("critical") || lower.includes("most high") || lower.includes("بہت زیادہ")) {
    parsed.riskBand = "critical";
  } else if (lower.includes("high risk") || lower.includes("high") || lower.includes("زیادہ خطرہ")) {
    parsed.riskBand = "high";
  } else if (lower.includes("medium") || lower.includes("moderate")) {
    parsed.riskBand = "medium";
  } else if (lower.includes("low risk") || lower.includes("low") || lower.includes("کم خطرہ")) {
    parsed.riskBand = "low";
  }

  return parsed;
}

function buildDescription(q: ParsedQuery): string {
  const parts: string[] = [];
  if (q.engineCc) parts.push(`${q.engineCc}cc vehicle owners`);
  if (q.taxStatus === "zero") parts.push("with zero tax returns");
  if (q.taxStatus === "non-filer") parts.push("who are non-filers");
  if (q.taxStatus === "filer") parts.push("who are active filers");
  if (q.province) parts.push(`in ${q.province}`);
  if (q.riskBand) parts.push(`with ${q.riskBand} risk`);
  return parts.length ? parts.join(", ") : "All entities";
}

/* -------------------------------------------------------------------------- */
/* Speech Recognition types                                                    */
/* -------------------------------------------------------------------------- */

declare global {
  interface Window { SpeechRecognition: any; webkitSpeechRecognition: any; }
}

const RISK_COLORS: Record<string, string> = {
  critical: "#dc2626", high: "#f59e0b", medium: "#0ea5e9", low: "#01411C",
};

const LANG_CONFIG = {
  en: { code: "en-US", label: "English", hint: "Speak in English — e.g. 'Show high risk non-filers in Punjab'" },
  ur: { code: "ur-PK", label: "اردو",   hint: "اردو میں بولیں — مثال: Punjab mein high risk non-filers" },
};

const TEMPLATES: Record<"en" | "ur", string[]> = {
  en: [
    "Show high risk entities in Sindh",
    "Critical non-filers in Punjab",
    "Show all entities in Karachi",
    "High risk filers in Islamabad",
  ],
  ur: [
    "Punjab mein high risk non-filer dikhao",
    "Karachi ke critical risk entities",
    "Sindh mein sab entities dikhao",
    "Islamabad ke filer entities",
  ],
};

/* -------------------------------------------------------------------------- */
/* Component                                                                    */
/* -------------------------------------------------------------------------- */

export default function VoiceEntitySearch() {
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsedQuery, setParsedQuery] = useState<ParsedQuery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waveActive, setWaveActive] = useState(false);
  const recognitionRef = useRef<any>(null);

  const hasSpeechAPI = typeof window !== "undefined" &&
    !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const { data: entityData, isLoading } = useListEntities({
    province: parsedQuery?.province as any,
    risk_band: parsedQuery?.riskBand as any,
    limit: 25,
  });

  const filteredEntities = entityData?.entities ?? [];

  const runQuery = useCallback((text: string) => {
    if (!text.trim()) return;
    setTranscript(text);
    setParsedQuery(parseQuery(text, lang));
  }, [lang]);

  const startListening = useCallback(() => {
    setError(null);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setError("Speech recognition is not available. Please use Google Chrome or Microsoft Edge.");
      return;
    }

    const recognition = new SR();
    recognition.lang = LANG_CONFIG[lang].code;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => { setIsListening(true); setWaveActive(true); };
    recognition.onend = () => { setIsListening(false); setWaveActive(false); };

    recognition.onresult = (event: any) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += t;
        else interim += t;
      }
      const combined = (final || interim).trim();
      if (combined) setTranscript(combined);
      // Auto-run search as soon as a final result arrives
      if (final.trim()) {
        runQuery(final.trim());
      }
    };

    recognition.onerror = (event: any) => {
      const msg: Record<string, string> = {
        "no-speech":      "No speech detected. Please speak clearly and try again.",
        "audio-capture":  "Microphone not found. Please connect a microphone.",
        "not-allowed":    "Microphone access was denied. Please allow microphone permission.",
        "network":        "Network error. Check your internet connection.",
      };
      setError(msg[event.error] ?? `Recognition error: ${event.error}. Please try again.`);
      setIsListening(false);
      setWaveActive(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [lang, runQuery]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
    setWaveActive(false);
  }, []);

  const chartData = ["critical", "high", "medium", "low"]
    .map((band) => ({
      band: band.charAt(0).toUpperCase() + band.slice(1),
      count: filteredEntities.filter((e) => e.riskBand === band).length,
      fill: RISK_COLORS[band],
    }))
    .filter((d) => d.count > 0);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">

      {/* Page header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Mic className="w-6 h-6 text-primary" />
            Voice Entity Search
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Search compliance records using your voice or text — supports English and Urdu.
          </p>
        </div>

        {/* Language selector */}
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-gray-400" />
          {(["en", "ur"] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={cn(
                "px-4 py-1.5 rounded-full text-sm font-medium border transition-all",
                lang === l
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-gray-600 border-gray-200 hover:border-primary/40"
              )}
            >
              {LANG_CONFIG[l].label}
            </button>
          ))}
        </div>
      </div>

      {/* Voice control panel */}
      <Card className="border-primary/20">
        <CardContent className="p-8">
          <div className="flex flex-col items-center gap-6">

            {/* Mic button with pulse rings */}
            <div className="relative">
              {waveActive && [1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="absolute rounded-full border-2 border-primary/25 animate-ping"
                  style={{
                    inset: -(i * 16),
                    animationDelay: `${i * 0.18}s`,
                    animationDuration: "1.4s",
                  }}
                />
              ))}
              <button
                onClick={isListening ? stopListening : startListening}
                disabled={!hasSpeechAPI}
                title={hasSpeechAPI ? "Click to speak" : "Speech recognition not available in this browser"}
                className={cn(
                  "relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg focus:outline-none",
                  isListening
                    ? "bg-red-500 text-white shadow-red-200 scale-110"
                    : "bg-primary text-white hover:bg-primary/90 hover:scale-105 disabled:opacity-40 disabled:cursor-not-allowed"
                )}
              >
                {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
              </button>
            </div>

            {/* Status text */}
            <div className="text-center">
              {isListening ? (
                <p className="text-sm font-semibold text-red-600 flex items-center gap-2">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  Listening — speak now ({LANG_CONFIG[lang].label})
                </p>
              ) : (
                <p className="text-sm text-gray-500">{LANG_CONFIG[lang].hint}</p>
              )}
              {!hasSpeechAPI && (
                <p className="text-xs text-amber-600 mt-1">
                  Use Google Chrome or Microsoft Edge for voice recognition.
                </p>
              )}
            </div>

            {/* Live transcript */}
            {transcript && (
              <div className="w-full max-w-xl bg-gray-50 border rounded-xl p-4 text-center">
                <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1.5">Recognised</p>
                <p className="text-base font-medium text-gray-800" dir="auto">{transcript}</p>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="w-full max-w-xl flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                {error}
              </div>
            )}
          </div>

          {/* Search Templates */}
          <div className="mt-8 pt-6 border-t">
            <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-3">
              Search Templates — click to run
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES[lang].map((q, i) => (
                <button
                  key={i}
                  onClick={() => runQuery(q)}
                  className="text-xs bg-white border hover:border-primary/40 hover:bg-primary/5 text-gray-600 hover:text-primary px-3 py-1.5 rounded-full transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Parsed intent banner */}
      {parsedQuery && (
        <Card className="border-green-200 bg-green-50/50">
          <CardContent className="p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-green-800">Search Intent Identified</p>
              <p className="text-sm text-green-700 mt-0.5">{buildDescription(parsedQuery)}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                {parsedQuery.engineCc && (
                  <Badge variant="outline" className="text-[10px]">{parsedQuery.engineCc}cc engine</Badge>
                )}
                {parsedQuery.taxStatus && (
                  <Badge variant="outline" className="text-[10px]">{parsedQuery.taxStatus}</Badge>
                )}
                {parsedQuery.province && (
                  <Badge variant="outline" className="text-[10px]">{parsedQuery.province}</Badge>
                )}
                {parsedQuery.riskBand && (
                  <Badge variant="outline" className="text-[10px]">{parsedQuery.riskBand} risk</Badge>
                )}
              </div>
            </div>
            <button
              onClick={() => { setParsedQuery(null); setTranscript(""); }}
              className="text-green-400 hover:text-green-600 text-lg leading-none"
              title="Clear search"
            >×</button>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {parsedQuery && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Entity results table */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Search className="w-5 h-5 text-primary" />
                  Results
                  {!isLoading && (
                    <Badge className="bg-primary text-white text-[10px]">
                      {filteredEntities.length} found
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-y-auto max-h-[440px]">
                {isLoading ? (
                  <div className="p-8 text-center text-gray-400 text-sm">Searching...</div>
                ) : filteredEntities.length === 0 ? (
                  <div className="p-8 text-center text-gray-400 text-sm">
                    No entities matched. Try a different search.
                  </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-500">Name</th>
                        <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-500">CNIC</th>
                        <th className="text-left p-3 text-xs uppercase tracking-wider text-gray-500">Province</th>
                        <th className="text-right p-3 text-xs uppercase tracking-wider text-gray-500">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredEntities.map((e) => (
                        <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                          <td className="p-3 font-medium">{e.canonicalName}</td>
                          <td className="p-3 font-mono text-xs text-gray-500">{e.cnic ?? "—"}</td>
                          <td className="p-3 text-gray-600">{e.province}</td>
                          <td className="p-3 text-right"><RiskBadge level={e.riskBand} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Risk breakdown chart */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Zap className="w-5 h-5 text-primary" />
                  Risk Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[260px]">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="band" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Entities">
                        {chartData.map((d, i) => (
                          <Cell key={i} fill={d.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-sm text-gray-400">
                    No results to display
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
