import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "next-themes";

import { AppLayout } from "@/components/AppLayout";
import Auth from "./pages/Auth";
import OAuthConsent from "./pages/OAuthConsent";
import Landing from "./pages/Landing";
import Index from "./pages/Index";
import Pipeline from "./pages/Pipeline";
import Contacts from "./pages/Contacts";
import Companies from "./pages/Companies";
import Activities from "./pages/Activities";
import Forecast from "./pages/Forecast";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import DataImportExport from "./pages/DataImportExport";
import Tasks from "./pages/Tasks";
import CalendarView from "./pages/CalendarView";
import NotFound from "./pages/NotFound";

/**
 * Il motivo, da qualunque forma abbia l'errore.
 *
 * Gli errori di Supabase NON sono `Error`: sono oggetti semplici con
 * `message`, `details`, `hint` e `code`. La prima versione di questo
 * gestore controllava `instanceof Error` e quindi cadeva sempre nel testo
 * generico — il riquadro compariva, ma non diceva niente, che è metà del
 * guasto di prima con un colore più acceso.
 */
function motivo(errore: unknown): string {
  const e = errore as { message?: string; details?: string; hint?: string } | null;
  const testo = [e?.message, e?.details, e?.hint].filter(Boolean).join(" · ");
  return testo || "Riprovate. Se succede ancora, segnalatelo con quello che stavate facendo.";
}

/**
 * Ogni operazione che fallisce lo dice.
 *
 * Prima nessuna lo diceva: nove componenti su nove passavano un `onSuccess`
 * e nessun `onError`. Chi premeva «Crea» su un impegno che il server
 * rifiutava non vedeva niente — nessun messaggio, il modulo ancora lì, i dati
 * ancora dentro — e concludeva che il gestionale fosse rotto o scollegato.
 * Un guasto muto costa più del guasto.
 *
 * Sta qui e non nei nove componenti perché di posti così ce n'è uno solo:
 * aggiungerlo a mano a ogni chiamata vuol dire dimenticarlo alla prossima.
 * Un `onError` scritto sulla singola mutazione continua a funzionare e si
 * aggiunge a questo, non lo sostituisce.
 */
const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (errore) => {
      toast({
        title: "Non è riuscito",
        description: motivo(errore),
        variant: "destructive",
      });
      // Il motivo tecnico per intero, per chi apre la console: il riquadro
      // deve restare leggibile, ma la riga esatta serve a chi ripara.
      console.error("[operazione fallita]", errore);
    },
  }),
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/auth" element={<Auth />} />
              {/* La pagina dove si autorizza un'AI: pubblica, ma dentro rimanda
                  all'accesso se non c'e' una sessione. Il percorso deve restare
                  uguale a oauth_server_authorization_path su Supabase. */}
              <Route path="/oauth/consenso" element={<OAuthConsent />} />
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Index />} />
                <Route path="/pipeline" element={<Pipeline />} />
                <Route path="/contacts" element={<Contacts />} />
                <Route path="/companies" element={<Companies />} />
                <Route path="/activities" element={<Activities />} />
                <Route path="/forecast" element={<Forecast />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/data" element={<DataImportExport />} />
                <Route path="/tasks" element={<Tasks />} />
                <Route path="/calendar" element={<CalendarView />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
