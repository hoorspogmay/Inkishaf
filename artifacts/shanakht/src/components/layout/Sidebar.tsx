import { useLocation, Link } from "wouter";
import {
  LayoutDashboard,
  Network,
  Search,
  Bot,
  FileText,
  BarChart,
  LogOut,
  GitMerge,
  BrainCircuit,
  Target,
  Mic,
  MapPin,
  Presentation,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useGetMe } from "@workspace/api-client-react";

export function Sidebar() {
  const [location, setLocation] = useLocation();
  const { data: user } = useGetMe();

  const links = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/graph", label: "Knowledge Graph", icon: Network },
    { href: "/entity-resolution", label: "Entity Resolution", icon: GitMerge },
    { href: "/graph-intelligence", label: "Graph Intelligence", icon: BrainCircuit },
    { href: "/voice-query", label: "Voice Entity Search", icon: Mic },
    { href: "/gis-map", label: "GIS Map", icon: MapPin },
    { href: "/investigations", label: "Investigations", icon: Search },
    { href: "/ai-investigator", label: "AI Investigator", icon: Bot },
    { href: "/model-evaluation", label: "Model Evaluation", icon: Target },
    { href: "/reports", label: "Reports", icon: FileText },
    { href: "/analytics", label: "Analytics", icon: BarChart },
    { href: "/pitch-deck", label: "Platform Overview", icon: Presentation },
  ];

  const handleLogout = () => {
    localStorage.removeItem("inkishaf_token");
    setLocation("/login");
  };

  return (
    <div className="w-64 bg-sidebar border-r border-sidebar-border h-screen flex flex-col flex-shrink-0 text-sidebar-foreground relative overflow-hidden">
      {/* Subtle grid pattern */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
        }}
      />
      {/* Top gold accent line */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent" />

      {/* Logo only — centered */}
      <div className="relative z-10 py-5 flex justify-center border-b border-sidebar-border/50">
        <div className="relative">
          <div className="absolute inset-0 blur-xl bg-green-400/20 rounded-full" />
          <img
            src="/inkishaf-logo.png"
            alt="انکشاف"
            className="relative w-16 h-16 object-contain drop-shadow-lg"
          />
        </div>
      </div>

      {/* Nav */}
      <nav className="relative z-10 flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive =
            location === link.href ||
            (link.href !== "/" && location.startsWith(link.href));

          return (
            <Link key={link.href} href={link.href}>
              <div
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-all duration-200 group",
                  isActive
                    ? "bg-primary text-white font-semibold shadow-lg shadow-primary/30"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "w-4 h-4 shrink-0 transition-colors",
                    isActive ? "text-[#C9A84C]" : "text-sidebar-foreground/50 group-hover:text-[#C9A84C]"
                  )}
                />
                <span className="text-sm">{link.label}</span>
                {isActive && (
                  <div className="ml-auto w-1 h-4 rounded-full bg-[#C9A84C]" />
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="relative z-10 p-3 border-t border-sidebar-border/50">
        <div className="flex items-center gap-3 p-2 rounded-lg bg-sidebar-accent/40">
          <div className="w-8 h-8 rounded-full bg-primary/60 border border-[#C9A84C]/40 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-[#C9A84C]">
              {user?.name?.[0]?.toUpperCase() || "O"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{user?.name || "Officer"}</p>
            <span className="text-[10px] text-[#C9A84C] uppercase font-bold tracking-wider">
              {user?.role?.replace("_", " ") || "TAX ENFORCEMENT"}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 text-sidebar-foreground/40 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
