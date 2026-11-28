import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchX, ArrowLeft, Home } from "lucide-react";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [countdown, setCountdown] = useState(15);

  useEffect(() => {
    // Il messaggio era quello del template, in inglese. Serve solo a ritrovare
    // nei log l'indirizzo sbagliato, quindi resta — ma nella lingua del
    // progetto, come tutto il resto.
    console.error("Pagina non trovata, indirizzo richiesto:", location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          navigate("/dashboard");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [navigate]);

  const wittyLines = [
    "Questa pagina è uscita dalla pipeline.",
    "Abbiamo cercato in tutti gli stadi. Niente.",
    "Nessuna traccia: forse l'indirizzo è cambiato.",
    "Neanche il nostro miglior venditore riuscirebbe a chiudere questa pagina.",
  ];

  const randomLine = wittyLines[Math.floor(Math.random() * wittyLines.length)];

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="text-center max-w-lg space-y-6">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-primary/10">
          <SearchX className="h-12 w-12 text-primary" />
        </div>

        <div className="space-y-2">
          {/* Niente font scritto a mano: qui c'era "Space Grotesk", che il
              prodotto non carica da nessuna parte, quindi il 404 cadeva sul
              sans-serif di sistema. Senza l'override eredita Outfit dal body. */}
          <h1 className="text-7xl font-bold text-primary">404</h1>
          <p className="text-xl font-medium text-foreground">Pagina non trovata</p>
        </div>

        <p className="text-muted-foreground text-lg italic">"{randomLine}"</p>

        <p className="text-sm text-muted-foreground">
          Vi riportiamo alla panoramica fra{" "}
          <span className="font-semibold text-primary">{countdown}s</span>
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button onClick={() => navigate(-1)} variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Torna indietro
          </Button>
          <Button onClick={() => navigate("/dashboard")} className="gap-2">
            <Home className="h-4 w-4" />
            Panoramica
          </Button>
        </div>

        <p className="text-xs text-muted-foreground/60">
          Indirizzo richiesto: <code className="rounded bg-muted px-1.5 py-0.5">{location.pathname}</code>
        </p>
      </div>
    </div>
  );
};

export default NotFound;
