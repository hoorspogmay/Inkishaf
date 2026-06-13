import { useState } from "react";
import { useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Lock, Mail, Shield } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data) => {
        localStorage.setItem("inkishaf_token", data.token);
        setLocation("/");
      },
      onError: () => {
        toast({
          title: "تصدیق ناکام",
          description: "غلط credentials۔ دوبارہ کوشش کریں۔",
          variant: "destructive",
        });
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ data: { email, password } });
  };

  return (
    <div className="min-h-screen w-full flex bg-[#030f07]">
      {/* Left hero panel */}
      <div className="hidden lg:flex flex-col w-[55%] relative overflow-hidden">
        {/* Grid pattern overlay */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)
            `,
            backgroundSize: "40px 40px",
          }}
        />
        {/* Radial glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#01411C55_0%,_transparent_70%)]" />
        {/* Gold accent top line */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent" />

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center flex-1 px-16">
          {/* Eagle Logo — انکشاف already written inside the logo */}
          <div className="mb-6 relative">
            <div className="absolute inset-0 blur-3xl bg-green-600/20 rounded-full scale-150" />
            <img
              src="/inkishaf-logo.png"
              alt="انکشاف"
              className="relative w-64 h-64 object-contain drop-shadow-2xl"
            />
          </div>

          {/* Gold divider */}
          <div className="flex items-center gap-3 my-5 w-full max-w-xs">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent to-[#C9A84C]" />
            <div className="w-2 h-2 rotate-45 bg-[#C9A84C]" />
            <div className="flex-1 h-px bg-gradient-to-l from-transparent to-[#C9A84C]" />
          </div>

          <p className="text-white/70 text-lg tracking-[0.25em] uppercase font-light text-center mb-2">
            National Tax Intelligence
          </p>
          <p className="text-white/70 text-lg tracking-[0.25em] uppercase font-light text-center mb-10">
            & Compliance Platform
          </p>

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-6 w-full max-w-sm mt-4">
            {[
              { value: "1,119", label: "Entities" },
              { value: "3,652", label: "Records" },
              { value: "4", label: "Datasets" },
            ].map((s) => (
              <div key={s.label} className="text-center p-3 border border-white/10 rounded-lg bg-white/5 backdrop-blur-sm">
                <div className="text-[#C9A84C] font-bold text-xl font-mono">{s.value}</div>
                <div className="text-white/50 text-xs tracking-widest uppercase mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom restricted badge */}
        <div className="relative z-10 pb-8 flex justify-center">
          <div className="flex items-center gap-2 px-4 py-2 border border-red-500/30 rounded-full bg-red-500/10">
            <div className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
            <span className="text-red-400/90 text-xs tracking-widest uppercase font-semibold">
              Restricted Access — Authorized Personnel Only
            </span>
          </div>
        </div>
      </div>

      {/* Right login panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-white relative">
        {/* Top gold accent */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#C9A84C] via-[#01411C] to-[#C9A84C]" />

        {/* Mobile logo */}
        <div className="lg:hidden flex flex-col items-center mb-10">
          <img src="/inkishaf-logo.png" alt="انکشاف" className="w-24 h-24 object-contain" />
          <h1
            className="text-5xl font-bold text-primary mt-3"
            style={{ fontFamily: "'Noto Nastaliq Urdu', serif" }}
          >
            انکشاف
          </h1>
        </div>

        <div className="w-full max-w-sm">
          {/* Shield icon */}
          <div className="flex justify-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-inner">
              <Shield className="w-8 h-8 text-primary" />
            </div>
          </div>

          <h2 className="text-2xl font-bold text-gray-900 text-center mb-1">Officer Login</h2>
          <p className="text-gray-500 text-sm text-center mb-8">
            Enter your secure credentials to access the intelligence grid
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-semibold text-gray-700">
                Official Email
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  placeholder="officer@inkishaf.gov.pk"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="pl-9 h-12 border-gray-200 focus:border-primary focus:ring-primary/20"
                  disabled={loginMutation.isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-semibold text-gray-700">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pl-9 h-12 border-gray-200 focus:border-primary focus:ring-primary/20"
                  disabled={loginMutation.isPending}
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-base font-bold tracking-widest bg-primary hover:bg-primary/90 shadow-lg shadow-primary/25 transition-all"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  AUTHENTICATING...
                </>
              ) : (
                "SECURE LOGIN"
              )}
            </Button>
          </form>

          {/* Footer */}
          <div className="mt-10 pt-6 border-t border-gray-100 text-center space-y-1">
            <p className="text-xs text-gray-400 tracking-wider uppercase font-mono">
              Federal Board of Revenue — Intelligence Wing
            </p>
            <p className="text-xs text-gray-400 font-mono">
              All access attempts are logged and monitored
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
