export function Ticker() {
  const items = [
    "NATIONAL TAX INTELLIGENCE GRID ACTIVE",
    "12 CRITICAL ENTITIES FLAGGED FOR IMMEDIATE ACTION",
    "PUNJAB COMPLIANCE INDEX: 67.3% (+2.1 FROM LAST MONTH)",
    "ENTITY RESOLUTION ENGINE: 4 NEW HIGH-RISK MATCHES IDENTIFIED TODAY",
    "AI DOSSIER GENERATION AVAILABLE FOR ALL CRITICAL ENTITIES",
    "CROSS-DATABASE VERIFICATION: FBR • EXCISE • UTILITY • LAND REGISTRY"
  ];

  return (
    <div className="bg-primary text-primary-foreground h-8 flex flex-shrink-0 items-center overflow-hidden relative text-xs font-bold tracking-wider">
      <div className="absolute left-0 top-0 bottom-0 bg-primary z-10 px-4 flex items-center shadow-[10px_0_10px_rgba(1,65,28,1)]">
        <span className="text-green-400 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
          LIVE INTEL
        </span>
      </div>
      <div className="flex whitespace-nowrap animate-marquee pl-[120px]">
        {items.map((item, i) => (
          <span key={i} className="mx-8 flex items-center">
            <span className="w-1 h-1 rounded-full bg-primary-foreground/50 mx-8"></span>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
