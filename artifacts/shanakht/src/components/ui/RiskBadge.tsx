import { cn } from "@/lib/utils";

interface RiskBadgeProps {
  level: "low" | "medium" | "high" | "critical";
  className?: string;
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const isCritical = level === "critical";
  
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        {
          "bg-green-100 text-green-800": level === "low",
          "bg-amber-100 text-amber-800": level === "medium",
          "bg-orange-100 text-orange-800": level === "high",
          "bg-red-100 text-red-800": level === "critical",
          "animate-pulse": isCritical
        },
        className
      )}
    >
      {isCritical && <span className="mr-1.5 flex h-2 w-2 rounded-full bg-red-600" />}
      {level.toUpperCase()}
    </span>
  );
}
