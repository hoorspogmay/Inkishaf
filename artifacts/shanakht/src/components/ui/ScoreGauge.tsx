import { cn } from "@/lib/utils";

interface ScoreGaugeProps {
  score: number;
  className?: string;
}

export function ScoreGauge({ score, className }: ScoreGaugeProps) {
  const radius = 60;
  const strokeWidth = 12;
  const normalizedRadius = radius - strokeWidth / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  // Semicircle
  const strokeDashoffset = circumference - (score / 100) * (circumference / 2);

  let color = "text-green-500";
  let label = "LOW RISK";
  if (score >= 80) {
    color = "text-red-600";
    label = "CRITICAL";
  } else if (score >= 60) {
    color = "text-orange-500";
    label = "HIGH RISK";
  } else if (score >= 40) {
    color = "text-amber-500";
    label = "MEDIUM RISK";
  }

  return (
    <div className={cn("relative flex flex-col items-center justify-center", className)}>
      <svg
        height={radius}
        width={radius * 2}
        className="transform overflow-visible"
      >
        <path
          stroke="currentColor"
          fill="transparent"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference / 2} ${circumference}`}
          style={{ strokeLinecap: "round" }}
          className="text-gray-200"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <path
          stroke="currentColor"
          fill="transparent"
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset, strokeLinecap: "round" }}
          className={cn("transition-all duration-1000 ease-in-out", color)}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <div className="absolute top-[30px] flex flex-col items-center">
        <span className="text-3xl font-bold font-mono">{Math.round(score)}</span>
      </div>
      <div className={cn("mt-2 text-xs font-bold tracking-wider", color)}>
        {label}
      </div>
    </div>
  );
}
