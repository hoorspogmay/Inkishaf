import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setupApiClient } from "@/lib/api-client";
import { Layout } from "@/components/layout/Layout";

import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import Investigations from "@/pages/investigations";
import InvestigationDetail from "@/pages/investigation-detail";
import Graph from "@/pages/graph";
import AiInvestigator from "@/pages/ai-investigator";
import Reports from "@/pages/reports";
import Analytics from "@/pages/analytics";
import EntityResolution from "@/pages/entity-resolution";
import GraphIntelligence from "@/pages/graph-intelligence";
import ModelEvaluation from "@/pages/model-evaluation";
import VoiceQuery from "@/pages/voice-query";
import GisMap from "@/pages/gis-map";
import PitchDeck from "@/pages/pitch-deck";

setupApiClient();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [location, setLocation] = useLocation();

  useEffect(() => {
    const token = localStorage.getItem("inkishaf_token");
    if (!token) {
      setLocation("/login");
    }
  }, [location, setLocation]);

  const token = localStorage.getItem("inkishaf_token");
  if (!token) return null;

  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />

      <Route path="/">
        <ProtectedRoute component={Dashboard} />
      </Route>
      <Route path="/investigations">
        <ProtectedRoute component={Investigations} />
      </Route>
      <Route path="/investigations/:id">
        <ProtectedRoute component={InvestigationDetail} />
      </Route>
      <Route path="/graph">
        <ProtectedRoute component={Graph} />
      </Route>
      <Route path="/ai-investigator">
        <ProtectedRoute component={AiInvestigator} />
      </Route>
      <Route path="/voice-query">
        <ProtectedRoute component={VoiceQuery} />
      </Route>
      <Route path="/gis-map">
        <ProtectedRoute component={GisMap} />
      </Route>
      <Route path="/pitch-deck">
        <ProtectedRoute component={PitchDeck} />
      </Route>
      <Route path="/reports">
        <ProtectedRoute component={Reports} />
      </Route>
      <Route path="/analytics">
        <ProtectedRoute component={Analytics} />
      </Route>
      <Route path="/entity-resolution">
        <ProtectedRoute component={EntityResolution} />
      </Route>
      <Route path="/graph-intelligence">
        <ProtectedRoute component={GraphIntelligence} />
      </Route>
      <Route path="/model-evaluation">
        <ProtectedRoute component={ModelEvaluation} />
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
