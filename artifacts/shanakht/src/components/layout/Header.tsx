import { useState, useEffect } from "react";
import { useGetMe } from "@workspace/api-client-react";

export function Header() {
  const [time, setTime] = useState(new Date());
  const { data: user } = useGetMe();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = time.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const formattedTime = time.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <header className="bg-white border-b border-gray-200 h-14 flex items-center justify-between px-6 flex-shrink-0 shadow-sm">
      {/* Left: logo only */}
      <div className="flex items-center">
        <img src="/inkishaf-logo.png" alt="انکشاف" className="w-9 h-9 object-contain" />
      </div>

      {/* Right: clock + user */}
      <div className="flex items-center gap-5">
        <div className="flex items-center gap-2 text-xs font-mono text-gray-600 bg-gray-50 px-3 py-1.5 rounded-md border border-gray-200">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          <span className="text-gray-500">{formattedDate}</span>
          <span className="text-gray-300">|</span>
          <span className="font-bold text-gray-800">{formattedTime} PKT</span>
        </div>

        <div className="flex flex-col items-end">
          <span className="text-sm font-semibold text-gray-800 leading-tight">
            {user?.name || "Officer"}
          </span>
          <span className="text-[10px] text-gray-400 uppercase tracking-wider">
            {user?.role?.replace("_", " ") || "Tax Enforcement"}
          </span>
        </div>
      </div>
    </header>
  );
}
