import { PRODOTTO } from "@/prodotto";
import { useState, createContext, useContext } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowRight, BarChart3, Users, Zap } from "lucide-react";
import { z } from "zod";
import { sanitizeErrorMessage } from "@/lib/sanitize";
import { DMark } from "@/components/DMark";
import { Separator } from "@/components/ui/separator";


const loginSchema = z.object({
  email: z.string().trim().email("Inserite un indirizzo email valido").max(255),
  password: z.string().min(8, "La password deve avere almeno 8 caratteri").max(128),
});

const signupSchema = loginSchema.extend({
  fullName: z.string().trim().min(1, "Il nome e cognome sono obbligatori").max(100, "Il nome non può superare i 100 caratteri"),
});

type AuthStyle = "mint" | "dark" | "photo";


export default function Auth() {
  const { session, loading } = useAuth();
  
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authStyle] = useState<AuthStyle>("mint");
  const { toast } = useToast();
  const [parametri] = useSearchParams();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Dopo l'accesso si torna DOVE si stava andando, non sempre alla panoramica.
  // La pagina di consenso manda qui chi non è entrato, con `?next=` addosso:
  // senza questa lettura la richiesta di autorizzazione veniva persa e il
  // collegamento di Claude non si chiudeva mai — con un errore che appariva
  // dalla parte sbagliata, dentro Claude, dove nessuno l'avrebbe collegato a
  // questa riga.
  //
  // Solo percorsi interni: `next` arriva dall'URL, quindi lo scrive chiunque
  // sappia mandare un link. Un `//altrove.it` o un `https://…` verrebbe
  // accettato dal browser come indirizzo assoluto, e questa diventerebbe una
  // pagina di accesso che rimbalza le persone fuori dal prodotto.
  if (session) {
    const dove = parametri.get("next") ?? "";
    const interno = dove.startsWith("/") && !dove.startsWith("//");
    return <Navigate to={interno ? dove : "/dashboard"} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const schema = isLogin ? loginSchema : signupSchema;
    const parsed = schema.safeParse({ email, password, fullName });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.errors.forEach((err) => { errs[err.path[0] as string] = err.message; });
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
        if (error) throw error;
      } else {
        const data = parsed.data as z.infer<typeof signupSchema>;
        const { error } = await supabase.auth.signUp({
          email: data.email,
          password: data.password,
          options: {
            data: { full_name: data.fullName },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        toast({
          title: "Controllate la posta",
          description: "Vi abbiamo inviato un link per confermare l'indirizzo e attivare l'accesso.",
        });
      }
    } catch (error: any) {
      toast({
        title: isLogin ? "Accesso non riuscito" : "Registrazione non riuscita",
        description: sanitizeErrorMessage(error.message || "Unknown error"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Style config per variant
  const isDark = authStyle === "dark";
  const isMint = authStyle === "mint";

  const leftPanelClasses = isMint
    ? "bg-surface-mint"
    : isDark
    ? "bg-teal-dark"
    : "relative";

  const textColor = isMint ? "text-foreground" : "text-white";
  const subtextColor = isMint ? "text-muted-foreground" : "text-white/60";
  const footerColor = isMint ? "text-muted-foreground/60" : "text-white/30";

  return (
    <div className="flex min-h-screen">
      {/* Left panel */}
      <div className={`hidden lg:flex lg:w-1/2 overflow-hidden ${leftPanelClasses}`}>
        {/* Photo background */}

        {/* Dark subtle glow */}
        {isDark && (
          <div
            className="absolute inset-0 opacity-30"
            style={{
              background: "radial-gradient(ellipse at 30% 80%, hsl(var(--teal-data) / 0.4), transparent 60%)",
            }}
          />
        )}

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-2">
            <DMark className="h-9 w-9" />
            <span className="font-bold text-xl tracking-tight">{PRODOTTO.nome}</span>
          </div>

          <div className="space-y-6">
            <h1 className={`text-5xl lg:text-6xl font-bold leading-[1.08] ${textColor}`}>
              Più trattative chiuse,<br />
              meno confusione.
            </h1>
            <p className={`text-lg max-w-md leading-relaxed ${subtextColor}`}>
              Il gestionale visivo che il vostro team usa davvero.
              Trascinate, rilasciate, chiudete.
            </p>
          </div>

          <p className={`text-sm ${footerColor}`}>
            © {new Date().getFullYear()} {PRODOTTO.nome} · {PRODOTTO.costruitoDa}
          </p>
        </div>
      </div>

      {/* Right panel — pure white, no card */}
      <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-12 bg-white dark:bg-card">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold mb-1">
            {isLogin ? "Bentornati" : "Create il vostro account"}
          </h2>
          <p className="text-sm text-muted-foreground mb-8">
            {isLogin ? "Entrate nella vostra pipeline" : "Bastano due minuti per iniziare"}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div className="space-y-2">
                <Label htmlFor="fullName">Nome e cognome</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Mario Rossi"
                  required
                  maxLength={100}
                />
                {fieldErrors.fullName && <p className="text-xs text-destructive">{fieldErrors.fullName}</p>}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mario@studio.it"
                required
                maxLength={255}
              />
              {fieldErrors.email && <p className="text-xs text-destructive">{fieldErrors.email}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
                maxLength={128}
              />
              {fieldErrors.password && <p className="text-xs text-destructive">{fieldErrors.password}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {isLogin ? "Entra" : "Registrati"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm">
            <span className="text-muted-foreground">
              {isLogin ? "Non avete ancora un account?" : "Avete già un account?"}
            </span>{" "}
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="font-medium text-primary hover:underline"
            >
              {isLogin ? "Registratevi" : "Entrate"}
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
